package com.pluto.ndi.workflow.dto;

import java.util.List;

public record WorkflowPage<T>(List<T> items, long totalElements, int page, int size) {
    public static <T> WorkflowPage<T> of(List<T> rows, int page, int size) {
        return new WorkflowPage<>(rows.stream().skip((long) page * size).limit(size).toList(),
                rows.size(), page, size);
    }
}
