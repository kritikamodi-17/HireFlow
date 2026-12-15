package com.hireflow.candidate;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

/**
 * Simple regex/keyword resume parser for skills and years of experience.
 */
@Component
public class ResumeParser {

    private static final List<String> KNOWN_SKILLS = List.of(
            "java", "spring", "spring boot", "kafka", "redis", "mysql", "postgresql", "mongodb",
            "react", "typescript", "javascript", "node", "python", "aws", "docker", "kubernetes",
            "sql", "rest", "graphql", "hibernate", "jpa", "ci/cd", "git", "microservices",
            "angular", "vue", "go", "golang", "rust", "c++", "c#", ".net", "azure", "gcp",
            "terraform", "ansible", "linux", "bash", "html", "css", "figma", "ux", "ui",
            "machine learning", "nlp", "tensorflow", "pytorch", "spark", "hadoop", "elasticsearch",
            "security", "oauth", "jwt", "agile", "scrum");

    private static final Pattern YEARS = Pattern.compile(
            "(?:(\\d{1,2})\\+?\\s*(?:years?|yrs?)\\s*(?:of\\s*)?(?:experience|exp)?)|"
                    + "(?:experience\\s*(?:of|:)?\\s*(\\d{1,2})\\+?\\s*(?:years?|yrs?))",
            Pattern.CASE_INSENSITIVE);

    public ParsedResume parse(String text) {
        String safe = text == null ? "" : text;
        return new ParsedResume(extractSkills(safe), extractYears(safe), safe);
    }

    public List<String> extractSkills(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        Set<String> found = new LinkedHashSet<>();
        for (String skill : KNOWN_SKILLS) {
            if (lower.contains(skill.toLowerCase(Locale.ROOT))) {
                found.add(capitalize(skill));
            }
        }
        return new ArrayList<>(found);
    }

    public int extractYears(String text) {
        Matcher matcher = YEARS.matcher(text);
        int max = 0;
        while (matcher.find()) {
            String g1 = matcher.group(1);
            String g2 = matcher.group(2);
            int years = Integer.parseInt(g1 != null ? g1 : g2);
            max = Math.max(max, years);
        }
        return Math.min(max, 40);
    }

    private String capitalize(String skill) {
        if (skill.length() <= 3 || skill.contains("/") || skill.contains("+") || skill.startsWith(".")) {
            return skill.toUpperCase(Locale.ROOT);
        }
        String[] parts = skill.split(" ");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) {
                sb.append(' ');
            }
            sb.append(Character.toUpperCase(parts[i].charAt(0))).append(parts[i].substring(1));
        }
        return sb.toString();
    }

    public record ParsedResume(List<String> skills, int yearsExperience, String resumeText) {}
}
