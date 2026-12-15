package com.hireflow.candidate;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.hireflow.common.ApiException;
import com.hireflow.common.AuditService;
import com.hireflow.common.TenantContext;
import com.hireflow.matching.EmbeddingProvider;

@Service
public class CandidateImportService {

    private final CandidateRepository candidateRepository;
    private final EmbeddingProvider embeddingProvider;
    private final AuditService auditService;

    public CandidateImportService(
            CandidateRepository candidateRepository,
            EmbeddingProvider embeddingProvider,
            AuditService auditService) {
        this.candidateRepository = candidateRepository;
        this.embeddingProvider = embeddingProvider;
        this.auditService = auditService;
    }

    @Transactional
    public Map<String, Object> importCsv(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("CSV file is required");
        }
        Long tenantId = TenantContext.requireTenantId();
        List<Candidate> created = new ArrayList<>();
        List<String> errors = new ArrayList<>();
        int rowNum = 0;

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
            String headerLine = reader.readLine();
            if (headerLine == null) {
                throw ApiException.badRequest("CSV is empty");
            }
            List<String> headers = parseCsvLine(headerLine).stream()
                    .map(h -> h.trim().toLowerCase(Locale.ROOT))
                    .toList();
            validateHeaders(headers);

            String line;
            while ((line = reader.readLine()) != null) {
                rowNum++;
                if (line.isBlank()) {
                    continue;
                }
                try {
                    List<String> cols = parseCsvLine(line);
                    Candidate candidate = mapRow(tenantId, headers, cols);
                    candidateRepository.findByTenantIdAndEmailIgnoreCase(tenantId, candidate.getEmail())
                            .ifPresent(existing -> {
                                throw ApiException.conflict("Candidate already exists: " + candidate.getEmail());
                            });
                    String embedText = candidate.getName() + " "
                            + String.join(" ", candidate.getSkills()) + " "
                            + (candidate.getResumeText() == null ? "" : candidate.getResumeText());
                    candidate.setEmbedding(embeddingProvider.embed(embedText));
                    created.add(candidateRepository.save(candidate));
                } catch (ApiException ex) {
                    errors.add("row " + rowNum + ": " + ex.getMessage());
                } catch (Exception ex) {
                    errors.add("row " + rowNum + ": " + ex.getMessage());
                }
            }
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw ApiException.badRequest("Failed to parse CSV: " + ex.getMessage());
        }

        auditService.log("IMPORT", "Candidate", null, "created=" + created.size() + " errors=" + errors.size());
        return Map.of(
                "imported", created.size(),
                "candidateIds", created.stream().map(Candidate::getId).toList(),
                "errors", errors);
    }

    private void validateHeaders(List<String> headers) {
        List<String> required = List.of("email", "fullname");
        for (String req : required) {
            if (!headers.contains(req)) {
                throw ApiException.badRequest("CSV missing required column: " + req);
            }
        }
    }

    private Candidate mapRow(Long tenantId, List<String> headers, List<String> cols) {
        String email = value(headers, cols, "email");
        String fullName = value(headers, cols, "fullname");
        if (email == null || email.isBlank() || fullName == null || fullName.isBlank()) {
            throw ApiException.badRequest("email and fullName are required");
        }
        Candidate candidate = new Candidate();
        candidate.setTenantId(tenantId);
        candidate.setEmail(email.trim());
        candidate.setName(fullName.trim());
        candidate.setPhone(blankToNull(value(headers, cols, "phone")));
        candidate.setSkills(parseSkills(value(headers, cols, "skills")));
        candidate.setYearsExperience(parseInt(value(headers, cols, "yearsexperience"), 0));
        candidate.setResumeText(blankToNull(value(headers, cols, "resumetext")));
        return candidate;
    }

    private String value(List<String> headers, List<String> cols, String name) {
        int idx = headers.indexOf(name);
        if (idx < 0 || idx >= cols.size()) {
            return null;
        }
        return cols.get(idx);
    }

    private List<String> parseSkills(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split("[|;,]"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    private int parseInt(String raw, int defaultValue) {
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        try {
            return Integer.parseInt(raw.trim());
        } catch (NumberFormatException e) {
            throw ApiException.badRequest("Invalid yearsExperience: " + raw);
        }
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    /**
     * Minimal RFC4180-ish CSV line parser supporting quoted fields.
     */
    static List<String> parseCsvLine(String line) {
        List<String> result = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean inQuotes = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (inQuotes) {
                if (c == '"') {
                    if (i + 1 < line.length() && line.charAt(i + 1) == '"') {
                        cur.append('"');
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    cur.append(c);
                }
            } else if (c == '"') {
                inQuotes = true;
            } else if (c == ',') {
                result.add(cur.toString());
                cur.setLength(0);
            } else {
                cur.append(c);
            }
        }
        result.add(cur.toString());
        return result;
    }
}
