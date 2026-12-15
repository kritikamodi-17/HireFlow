package com.hireflow.messaging;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.hireflow.common.TenantContext;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/templates")
public class MessageTemplateController {

    private final MessageTemplateRepository repository;

    public MessageTemplateController(MessageTemplateRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<MessageTemplateResponse> list() {
        Long tenantId = TenantContext.requireTenantId();
        return repository.findByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                .map(MessageTemplateResponse::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public MessageTemplateResponse create(@Valid @RequestBody MessageTemplateRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        MessageTemplate template = new MessageTemplate();
        template.setTenantId(tenantId);
        template.setChannel(request.channel());
        template.setName(request.name());
        template.setBody(request.body());
        return MessageTemplateResponse.from(repository.save(template));
    }
}
