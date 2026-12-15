package com.hireflow.candidate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class ResumeParserTest {

    private final ResumeParser parser = new ResumeParser();

    @Test
    void extractsSkillsAndYears() {
        String text = """
                Jane Doe
                5 years of experience building Java and Spring Boot services with Kafka and Redis.
                Also worked with Docker and AWS.
                """;
        ResumeParser.ParsedResume parsed = parser.parse(text);
        assertEquals(5, parsed.yearsExperience());
        assertTrue(parsed.skills().stream().anyMatch(s -> s.equalsIgnoreCase("Java")));
        assertTrue(parsed.skills().stream().anyMatch(s -> s.toLowerCase().contains("spring")));
        assertTrue(parsed.skills().stream().anyMatch(s -> s.equalsIgnoreCase("Kafka")));
    }

    @Test
    void handlesMissingYears() {
        ResumeParser.ParsedResume parsed = parser.parse("Familiar with React and TypeScript");
        assertEquals(0, parsed.yearsExperience());
        assertTrue(parsed.skills().size() >= 2);
    }
}
