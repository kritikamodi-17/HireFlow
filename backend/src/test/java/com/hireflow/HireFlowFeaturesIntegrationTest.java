package com.hireflow;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HireFlowFeaturesIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void whatsappTemplateCampaignVoiceRediscoveryCsvImportAndWebhooks() throws Exception {
        String token = login();

        MvcResult templateResult = mockMvc.perform(post("/api/v1/templates")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "channel": "WHATSAPP",
                                  "name": "WhatsApp outreach",
                                  "body": "Hi {{firstName}}, openings for {{jobTitle}} at {{company}} — interested?"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.channel").value("WHATSAPP"))
                .andReturn();
        long templateId = objectMapper.readTree(templateResult.getResponse().getContentAsString()).get("id").asLong();

        String csv = """
                email,fullName,phone,skills,yearsExperience,resumeText
                rediscovered@example.com,Redis Covered,+15550001111,"Java;Spring Boot;Kafka",5,Senior Java Spring Boot Kafka engineer
                csv.import@example.com,CSV Import,+15550002222,"Java;Redis",3,Java Redis developer
                """;
        MockMultipartFile file = new MockMultipartFile(
                "file", "candidates.csv", "text/csv", csv.getBytes());
        mockMvc.perform(multipart("/api/v1/candidates/import")
                        .file(file)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.imported", greaterThanOrEqualTo(2)));

        MvcResult jobResult = mockMvc.perform(post("/api/v1/jobs")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title":"Feature Java Engineer",
                                  "skills":["Java","Spring Boot","Kafka"],
                                  "minExperienceYears":2,
                                  "location":"Remote",
                                  "description":"Backend engineer Java Spring Kafka",
                                  "status":"OPEN"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.rediscovery").isArray())
                .andExpect(jsonPath("$.rediscovery", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.rediscovery[0].score").isNumber())
                .andExpect(jsonPath("$.rediscovery[0].explanation").isNotEmpty())
                .andReturn();
        long jobId = objectMapper.readTree(jobResult.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/v1/jobs/" + jobId + "/rediscovery")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].candidateId").exists())
                .andExpect(jsonPath("$[0].score").isNumber());

        MockMultipartFile resume = new MockMultipartFile(
                "resume",
                "resume.txt",
                "text/plain",
                "Pat Voice has 6 years with Java, Spring Boot, Kafka and interviews.".getBytes());
        MvcResult applyResult = mockMvc.perform(multipart("/api/v1/public/acme/jobs/" + jobId + "/apply")
                        .file(resume)
                        .param("name", "Pat Voice")
                        .param("email", "pat.voice@example.com")
                        .param("phone", "+15559876543"))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode applyJson = objectMapper.readTree(applyResult.getResponse().getContentAsString());
        long applicationId = applyJson.get("applicationId").asLong();
        long candidateId = applyJson.get("candidateId").asLong();

        mockMvc.perform(post("/api/v1/applications/" + applicationId + "/voice-screen")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.voiceTranscript").isNotEmpty())
                .andExpect(jsonPath("$.voiceScore").isNumber())
                .andExpect(jsonPath("$.voiceCompletedAt").isNotEmpty());

        mockMvc.perform(get("/api/v1/applications/" + applicationId + "/voice-screen")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.voiceScore").isNumber())
                .andExpect(jsonPath("$.voiceTranscript").value(org.hamcrest.Matchers.containsString("Q1:")));

        mockMvc.perform(post("/api/v1/campaigns")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "jobId": %d,
                                  "candidateIds": [%d],
                                  "channel": "WHATSAPP",
                                  "templateId": %d,
                                  "followUpHours": 24
                                }
                                """.formatted(jobId, candidateId, templateId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.channel").value("WHATSAPP"))
                .andExpect(jsonPath("$.template").value(org.hamcrest.Matchers.containsString("{{firstName}}")));

        mockMvc.perform(post("/api/v1/jobs/" + jobId + "/reengage")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "candidateIds": [%d],
                                  "channel": "WHATSAPP",
                                  "template": "Hi {{firstName}}, rediscovered for {{jobTitle}}"
                                }
                                """.formatted(
                                        objectMapper.readTree(jobResult.getResponse().getContentAsString())
                                                .get("rediscovery").get(0).get("candidateId").asLong())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.channel").value("WHATSAPP"));

        mockMvc.perform(post("/api/v1/webhooks")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "url": "http://127.0.0.1:9/hooks/hireflow",
                                  "secret": "test-webhook-secret",
                                  "events": ["application.stage_changed"],
                                  "active": true
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.url").value("http://127.0.0.1:9/hooks/hireflow"));

        mockMvc.perform(patch("/api/v1/applications/" + applicationId + "/stage")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"stage\":\"CONTACTED\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/notifications?limit=50")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].eventType").isNotEmpty());

        mockMvc.perform(get("/api/v1/notifications/stream")
                        .header("Authorization", "Bearer " + token)
                        .accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(status().isOk());
    }

    private String login() throws Exception {
        MvcResult login = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"recruiter@acme.com","password":"Demo@12345"}
                                """))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(login.getResponse().getContentAsString()).get("token").asText();
    }
}
