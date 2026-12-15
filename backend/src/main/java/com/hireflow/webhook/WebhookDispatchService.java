package com.hireflow.webhook;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationStage;

@Service
public class WebhookDispatchService {

    private static final Logger log = LoggerFactory.getLogger(WebhookDispatchService.class);
    private static final String STAGE_CHANGED = "application.stage_changed";
    private static final int MAX_ATTEMPTS = 3;

    private final WebhookSubscriptionRepository subscriptionRepository;
    private final WebhookDeliveryRepository deliveryRepository;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;

    public WebhookDispatchService(
            WebhookSubscriptionRepository subscriptionRepository,
            WebhookDeliveryRepository deliveryRepository,
            ObjectMapper objectMapper) {
        this.subscriptionRepository = subscriptionRepository;
        this.deliveryRepository = deliveryRepository;
        this.objectMapper = objectMapper;
        this.restClient = RestClient.create();
    }

    @Transactional
    public void enqueueApplicationStageChanged(Application app, ApplicationStage previous) {
        Map<String, Object> event = Map.of(
                "event", STAGE_CHANGED,
                "applicationId", app.getId(),
                "jobId", app.getJobId(),
                "candidateId", app.getCandidateId(),
                "tenantId", app.getTenantId(),
                "previousStage", previous.name(),
                "stage", app.getStage().name(),
                "occurredAt", Instant.now().toString());
        enqueue(app.getTenantId(), STAGE_CHANGED, event);
    }

    @Transactional
    public void enqueue(Long tenantId, String eventType, Map<String, Object> eventPayload) {
        try {
            String body = objectMapper.writeValueAsString(eventPayload);
            List<WebhookSubscription> subs = subscriptionRepository.findByTenantIdAndActiveTrue(tenantId);
            for (WebhookSubscription sub : subs) {
                if (sub.getEvents() == null || !sub.getEvents().contains(eventType)) {
                    continue;
                }
                String signature = WebhookSignature.sign(sub.getSecret(), body);
                WebhookDelivery delivery = new WebhookDelivery();
                delivery.setTenantId(tenantId);
                delivery.setSubscriptionId(sub.getId());
                delivery.setEventType(eventType);
                delivery.setPayload(body);
                delivery.setSignature(signature);
                delivery.setStatus("PENDING");
                delivery.setAttempts(0);
                delivery.setNextAttemptAt(Instant.now());
                deliveryRepository.save(delivery);
            }
        } catch (Exception e) {
            throw new IllegalStateException("Failed to enqueue webhook delivery", e);
        }
    }

    @Scheduled(fixedDelayString = "${hireflow.webhooks.retry-delay-ms:5000}")
    @Transactional
    public void processPendingDeliveries() {
        List<WebhookDelivery> due = deliveryRepository.findDueDeliveries(Instant.now());
        for (WebhookDelivery delivery : due) {
            attemptDelivery(delivery);
        }
    }

    private void attemptDelivery(WebhookDelivery delivery) {
        WebhookSubscription sub = subscriptionRepository.findById(delivery.getSubscriptionId()).orElse(null);
        if (sub == null || !sub.isActive()) {
            delivery.setStatus("FAILED");
            delivery.setLastError("Subscription missing or inactive");
            deliveryRepository.save(delivery);
            return;
        }

        delivery.setAttempts(delivery.getAttempts() + 1);
        String timestamp = Instant.now().toString();
        try {
            ResponseEntity<String> response = restClient.post()
                    .uri(sub.getUrl())
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-HireFlow-Signature", delivery.getSignature())
                    .header("X-HireFlow-Timestamp", timestamp)
                    .body(delivery.getPayload())
                    .retrieve()
                    .toEntity(String.class);
            int code = response.getStatusCode().value();
            delivery.setResponseCode(code);
            if (response.getStatusCode().is2xxSuccessful()) {
                delivery.setStatus("DELIVERED");
                delivery.setDeliveredAt(Instant.now());
                delivery.setLastError(null);
            } else {
                failOrRetry(delivery, "HTTP " + code);
            }
        } catch (Exception e) {
            log.debug("Webhook delivery {} failed: {}", delivery.getId(), e.getMessage());
            failOrRetry(delivery, e.getMessage());
        }
        deliveryRepository.save(delivery);
    }

    private void failOrRetry(WebhookDelivery delivery, String error) {
        delivery.setLastError(error == null ? "unknown" : error);
        if (delivery.getAttempts() >= MAX_ATTEMPTS) {
            delivery.setStatus("FAILED");
            return;
        }
        long backoffSeconds = switch (delivery.getAttempts()) {
            case 1 -> 5;
            case 2 -> 30;
            default -> 120;
        };
        delivery.setStatus("PENDING");
        delivery.setNextAttemptAt(Instant.now().plus(backoffSeconds, ChronoUnit.SECONDS));
    }
}
