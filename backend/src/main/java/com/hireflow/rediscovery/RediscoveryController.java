package com.hireflow.rediscovery;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.hireflow.campaign.CampaignRequest;
import com.hireflow.campaign.CampaignResponse;
import com.hireflow.campaign.CampaignService;
import com.hireflow.common.TenantContext;
import com.hireflow.job.Job;
import com.hireflow.job.JobService;
import com.hireflow.matching.MatchResult;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/jobs")
public class RediscoveryController {

    private final RediscoveryService rediscoveryService;
    private final JobService jobService;
    private final CampaignService campaignService;

    public RediscoveryController(
            RediscoveryService rediscoveryService,
            JobService jobService,
            CampaignService campaignService) {
        this.rediscoveryService = rediscoveryService;
        this.jobService = jobService;
        this.campaignService = campaignService;
    }

    @PostMapping("/{id}/rediscovery")
    public List<MatchResult> rediscovery(@PathVariable Long id) {
        Long tenantId = TenantContext.requireTenantId();
        Job job = jobService.requireJob(id);
        return rediscoveryService.findPastMatches(tenantId, job, 20);
    }

    @PostMapping("/{id}/reengage")
    @ResponseStatus(HttpStatus.CREATED)
    public CampaignResponse reengage(@PathVariable Long id, @Valid @RequestBody ReengageRequest request) {
        jobService.requireJob(id);
        String template = request.template();
        if ((template == null || template.isBlank()) && request.templateId() == null) {
            template = "Hi {{firstName}}, we rediscovered your profile for {{jobTitle}} at {{company}}. Interested?";
        }
        CampaignRequest campaignRequest = new CampaignRequest(
                id,
                request.candidateIds(),
                request.channel(),
                template,
                request.templateId(),
                24);
        return campaignService.create(campaignRequest);
    }
}
