package com.hireflow.webhook;

import java.time.Instant;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.hireflow.common.ApiException;
import com.hireflow.common.TenantContext;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/webhooks")
public class WebhookController {

    private final WebhookSubscriptionRepository repository;

    public WebhookController(WebhookSubscriptionRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<WebhookSubscriptionResponse> list() {
        Long tenantId = TenantContext.requireTenantId();
        return repository.findByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                .map(WebhookSubscriptionResponse::from)
                .toList();
    }

    @GetMapping("/{id}")
    public WebhookSubscriptionResponse get(@PathVariable Long id) {
        return WebhookSubscriptionResponse.from(require(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public WebhookSubscriptionResponse create(@Valid @RequestBody WebhookSubscriptionRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        WebhookSubscription sub = new WebhookSubscription();
        sub.setTenantId(tenantId);
        apply(sub, request);
        return WebhookSubscriptionResponse.from(repository.save(sub));
    }

    @PutMapping("/{id}")
    public WebhookSubscriptionResponse update(
            @PathVariable Long id,
            @Valid @RequestBody WebhookSubscriptionRequest request) {
        WebhookSubscription sub = require(id);
        apply(sub, request);
        sub.setUpdatedAt(Instant.now());
        return WebhookSubscriptionResponse.from(repository.save(sub));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        repository.delete(require(id));
    }

    private WebhookSubscription require(Long id) {
        Long tenantId = TenantContext.requireTenantId();
        return repository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> ApiException.notFound("Webhook not found: " + id));
    }

    private void apply(WebhookSubscription sub, WebhookSubscriptionRequest request) {
        sub.setUrl(request.url());
        sub.setSecret(request.secret());
        sub.setEvents(request.events());
        sub.setActive(request.active() == null || request.active());
    }
}
