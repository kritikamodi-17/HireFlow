package com.hireflow;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireflow.event.outbox.OutboxPublisher;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HireFlowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private OutboxPublisher outboxPublisher;

    @Test
    void loginCreateJobApplyMatchStageCampaignAnalytics() throws Exception {
        MvcResult login = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"recruiter@acme.com","password":"Demo@12345"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.role").value("RECRUITER"))
                .andReturn();
        String token = objectMapper.readTree(login.getResponse().getContentAsString()).get("token").asText();

        MvcResult jobResult = mockMvc.perform(post("/api/v1/jobs")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title":"Integration Java Engineer",
                                  "skills":["Java","Spring Boot","Kafka"],
                                  "minExperienceYears":2,
                                  "location":"Remote",
                                  "description":"Build HireFlow backend with Java Spring Boot Kafka",
                                  "status":"OPEN"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andReturn();
        long jobId = objectMapper.readTree(jobResult.getResponse().getContentAsString()).get("id").asLong();

        MockMultipartFile resume = new MockMultipartFile(
                "resume",
                "resume.txt",
                "text/plain",
                "Alex Candidate has 4 years of experience with Java, Spring Boot, Kafka and Redis.".getBytes());
        MvcResult applyResult = mockMvc.perform(multipart("/api/v1/public/acme/jobs/" + jobId + "/apply")
                        .file(resume)
                        .param("name", "Alex Candidate")
                        .param("email", "alex.candidate@example.com")
                        .param("phone", "+15551234567"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.applicationId").isNumber())
                .andExpect(jsonPath("$.candidateId").isNumber())
                .andReturn();
        JsonNode applyJson = objectMapper.readTree(applyResult.getResponse().getContentAsString());
        long applicationId = applyJson.get("applicationId").asLong();
        long candidateId = applyJson.get("candidateId").asLong();

        mockMvc.perform(get("/api/v1/jobs/" + jobId + "/matches")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].candidateId").exists())
                .andExpect(jsonPath("$[0].score").isNumber());

        mockMvc.perform(patch("/api/v1/applications/" + applicationId + "/stage")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"stage\":\"CONTACTED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value("CONTACTED"));

        mockMvc.perform(get("/api/v1/jobs/" + jobId + "/pipeline")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].applicationId").value(applicationId));

        mockMvc.perform(post("/api/v1/campaigns")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "jobId": %d,
                                  "candidateIds": [%d],
                                  "channel": "EMAIL",
                                  "template": "Hi, interested in chatting about the role?",
                                  "followUpHours": 24
                                }
                                """.formatted(jobId, candidateId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber());

        outboxPublisher.publishPending();

        mockMvc.perform(get("/api/v1/analytics/overview")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.funnelDropOff").exists())
                .andExpect(jsonPath("$.responseRate").isNumber());

        mockMvc.perform(get("/api/v1/public/acme/applications/" + applicationId + "/screening"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nextQuestion").isNotEmpty());
    }
}
