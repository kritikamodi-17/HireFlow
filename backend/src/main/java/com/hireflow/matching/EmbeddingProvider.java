package com.hireflow.matching;

/**
 * Pluggable embedding interface. Production can swap in a paid model;
 * default implementation is a free local HashingVectorizer / bag-of-words TF-IDF style embedder.
 */
public interface EmbeddingProvider {
    double[] embed(String text);

    double cosineSimilarity(double[] a, double[] b);
}
