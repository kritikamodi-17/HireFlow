package com.hireflow.matching;

import java.util.Locale;

import org.springframework.stereotype.Component;

/**
 * Local free embeddings via feature hashing (bag-of-words / TF style) + cosine similarity.
 * Never calls paid APIs.
 */
@Component
public class HashingVectorizerEmbeddingProvider implements EmbeddingProvider {

    public static final int DIMENSIONS = 256;

    @Override
    public double[] embed(String text) {
        double[] vector = new double[DIMENSIONS];
        if (text == null || text.isBlank()) {
            return vector;
        }
        String[] tokens = text.toLowerCase(Locale.ROOT).split("[^a-z0-9+#]+");
        for (String token : tokens) {
            if (token.isBlank() || token.length() < 2) {
                continue;
            }
            int hash = Math.floorMod(token.hashCode(), DIMENSIONS);
            int sign = (token.hashCode() & 1) == 0 ? 1 : -1;
            vector[hash] += sign;
        }
        normalize(vector);
        return vector;
    }

    @Override
    public double cosineSimilarity(double[] a, double[] b) {
        if (a == null || b == null || a.length == 0 || b.length == 0) {
            return 0.0;
        }
        int n = Math.min(a.length, b.length);
        double dot = 0;
        double normA = 0;
        double normB = 0;
        for (int i = 0; i < n; i++) {
            dot += a[i] * b[i];
            normA += a[i] * a[i];
            normB += b[i] * b[i];
        }
        if (normA == 0 || normB == 0) {
            return 0.0;
        }
        return dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    private void normalize(double[] vector) {
        double sum = 0;
        for (double v : vector) {
            sum += v * v;
        }
        if (sum == 0) {
            return;
        }
        double norm = Math.sqrt(sum);
        for (int i = 0; i < vector.length; i++) {
            vector[i] /= norm;
        }
    }
}
