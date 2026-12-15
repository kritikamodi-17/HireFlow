package com.hireflow.messaging;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Map;

import org.junit.jupiter.api.Test;

class TemplateRendererTest {

    private final TemplateRenderer renderer = new TemplateRenderer();

    @Test
    void rendersWhatsAppPlaceholders() {
        String body = "Hi {{firstName}}, role {{jobTitle}} at {{company}} in {{location}}.";
        String rendered = renderer.render(body, Map.of(
                "firstName", "Alex",
                "jobTitle", "Java Engineer",
                "company", "Acme",
                "location", "Remote"));
        assertEquals("Hi Alex, role Java Engineer at Acme in Remote.", rendered);
    }

    @Test
    void missingVariablesBecomeEmpty() {
        assertEquals("Hello !", renderer.render("Hello {{firstName}}!", Map.of()));
    }
}
