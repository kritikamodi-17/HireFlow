package com.hireflow.common;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class DoubleArrayConverter implements AttributeConverter<double[], String> {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Override
    public String convertToDatabaseColumn(double[] attribute) {
        try {
            return MAPPER.writeValueAsString(attribute == null ? new double[0] : attribute);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize embedding", e);
        }
    }

    @Override
    public double[] convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.isBlank()) {
            return new double[0];
        }
        try {
            return MAPPER.readValue(dbData, double[].class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to deserialize embedding", e);
        }
    }
}
