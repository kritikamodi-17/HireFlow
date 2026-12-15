package com.hireflow.campaign;

import java.util.Map;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal")
public class InternalFollowUpController {

    private final CampaignService campaignService;

    public InternalFollowUpController(CampaignService campaignService) {
        this.campaignService = campaignService;
    }

    @PostMapping("/run-followups")
    public Map<String, Object> runFollowUps() {
        int sent = campaignService.runFollowUps();
        return Map.of("queued", sent);
    }
}
