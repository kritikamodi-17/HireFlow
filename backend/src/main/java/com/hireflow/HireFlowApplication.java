package com.hireflow;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * HireFlow multi-tenant recruiting automation platform.
 *
 * Default profile is {@code embedded} (H2 + Caffeine + in-memory EventBus)
 * when {@code HIREFLOW_PROFILE} is unset — suitable for local/demo without Docker.
 * Set {@code HIREFLOW_PROFILE=docker} for MySQL + Kafka + Redis.
 */
@SpringBootApplication
@EnableScheduling
public class HireFlowApplication {

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(HireFlowApplication.class);
        if (System.getenv("HIREFLOW_PROFILE") == null
                && System.getProperty("spring.profiles.active") == null) {
            app.setAdditionalProfiles("embedded");
        } else if (System.getenv("HIREFLOW_PROFILE") != null
                && System.getProperty("spring.profiles.active") == null) {
            app.setAdditionalProfiles(System.getenv("HIREFLOW_PROFILE"));
        }
        app.run(args);
    }
}
