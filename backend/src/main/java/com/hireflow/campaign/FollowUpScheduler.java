package com.hireflow.campaign;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class FollowUpScheduler {

    private static final Logger log = LoggerFactory.getLogger(FollowUpScheduler.class);

    private final CampaignService campaignService;

    public FollowUpScheduler(CampaignService campaignService) {
        this.campaignService = campaignService;
    }

    @Scheduled(fixedDelayString = "${hireflow.followups.poll-ms:60000}")
    public void scheduledFollowUps() {
        int sent = campaignService.runFollowUps();
        if (sent > 0) {
            log.info("Queued {} follow-up messages", sent);
        }
    }
}
