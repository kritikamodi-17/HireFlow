package com.hireflow.webhook;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class WebhookSignatureTest {

    @Test
    void signsAndVerifiesHmacSha256() {
        String secret = "whsec_test_secret";
        String body = "{\"event\":\"application.stage_changed\",\"stage\":\"CONTACTED\"}";
        String signature = WebhookSignature.sign(secret, body);
        assertTrue(signature.startsWith("sha256="));
        assertTrue(WebhookSignature.verify(secret, body, signature));
        assertFalse(WebhookSignature.verify(secret, body + "x", signature));
        assertFalse(WebhookSignature.verify("other", body, signature));
    }
}
