package com.hireflow.candidate;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.hireflow.common.ApiException;
import com.hireflow.common.TenantContext;
import com.hireflow.job.Job;
import com.hireflow.job.JobRepository;
import com.hireflow.job.JobResponse;
import com.hireflow.job.JobStatus;
import com.hireflow.matching.EmbeddingProvider;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationService;
import com.hireflow.tenant.Tenant;
import com.hireflow.tenant.TenantRepository;

@RestController
@RequestMapping("/api/v1/public/{tenantSlug}")
public class PublicCareersController {

    private final TenantRepository tenantRepository;
    private final JobRepository jobRepository;
    private final CandidateRepository candidateRepository;
    private final ResumeParser resumeParser;
    private final EmbeddingProvider embeddingProvider;
    private final ApplicationService applicationService;

    public PublicCareersController(
            TenantRepository tenantRepository,
            JobRepository jobRepository,
            CandidateRepository candidateRepository,
            ResumeParser resumeParser,
            EmbeddingProvider embeddingProvider,
            ApplicationService applicationService) {
        this.tenantRepository = tenantRepository;
        this.jobRepository = jobRepository;
        this.candidateRepository = candidateRepository;
        this.resumeParser = resumeParser;
        this.embeddingProvider = embeddingProvider;
        this.applicationService = applicationService;
    }

    @GetMapping("/jobs")
    public List<JobResponse> listJobs(@PathVariable String tenantSlug) {
        Tenant tenant = requireTenant(tenantSlug);
        return jobRepository.findByTenantIdAndStatus(tenant.getId(), JobStatus.OPEN).stream()
                .map(JobResponse::from)
                .toList();
    }

    @PostMapping(value = "/jobs/{jobId}/apply", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> apply(
            @PathVariable String tenantSlug,
            @PathVariable Long jobId,
            @org.springframework.web.bind.annotation.RequestParam("name") String name,
            @org.springframework.web.bind.annotation.RequestParam("email") String email,
            @org.springframework.web.bind.annotation.RequestParam(value = "phone", required = false) String phone,
            @RequestPart(value = "resume", required = false) MultipartFile resume) {
        Tenant tenant = requireTenant(tenantSlug);
        Job job = jobRepository.findByIdAndTenantId(jobId, tenant.getId())
                .orElseThrow(() -> ApiException.notFound("Job not found"));
        if (job.getStatus() != JobStatus.OPEN) {
            throw ApiException.badRequest("Job is not open for applications");
        }

        String resumeText = extractResumeText(resume);
        ResumeParser.ParsedResume parsed = resumeParser.parse(resumeText);

        Candidate candidate = candidateRepository.findByTenantIdAndEmailIgnoreCase(tenant.getId(), email)
                .orElseGet(Candidate::new);
        candidate.setTenantId(tenant.getId());
        candidate.setName(name);
        candidate.setEmail(email);
        candidate.setPhone(phone);
        candidate.setSkills(parsed.skills());
        candidate.setYearsExperience(parsed.yearsExperience());
        candidate.setResumeText(parsed.resumeText());
        candidate.setEmbedding(embeddingProvider.embed(
                name + " " + String.join(" ", parsed.skills()) + " " + parsed.resumeText()));
        candidate = candidateRepository.save(candidate);

        try {
            TenantContext.setTenantId(tenant.getId());
            Application app = applicationService.createApplication(
                    tenant.getId(), job.getId(), candidate.getId(), "PUBLIC_CAREERS");
            return Map.of(
                    "applicationId", app.getId(),
                    "candidateId", candidate.getId(),
                    "stage", app.getStage().name(),
                    "skills", candidate.getSkills(),
                    "yearsExperience", candidate.getYearsExperience());
        } finally {
            TenantContext.clear();
        }
    }

    private Tenant requireTenant(String slug) {
        return tenantRepository.findBySlug(slug)
                .orElseThrow(() -> ApiException.notFound("Tenant not found: " + slug));
    }

    private String extractResumeText(MultipartFile resume) {
        if (resume == null || resume.isEmpty()) {
            return "";
        }
        String filename = resume.getOriginalFilename() == null ? "" : resume.getOriginalFilename().toLowerCase();
        try {
            byte[] bytes = resume.getBytes();
            if (filename.endsWith(".pdf") || isPdf(bytes)) {
                try (PDDocument doc = Loader.loadPDF(bytes)) {
                    return new PDFTextStripper().getText(doc);
                }
            }
            return new String(bytes, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw ApiException.badRequest("Unable to read resume: " + e.getMessage());
        }
    }

    private boolean isPdf(byte[] bytes) {
        return bytes.length > 4 && bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F';
    }
}
