package com.pluto.ndi.workflow.dto;

import com.pluto.ndi.shared.web.PageResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.PageRequest;

public record WorkflowPage<T>(List<T> items, long totalElements, int page, int size) {
    // Load every source before applying the unified filters and sort.
    public static <T> List<T> loadAll(Function<PageRequest, PageResponse<T>> fetch) {
        var rows = new ArrayList<T>();
        var request = PageRequest.of(0, 1024);
        while (true) {
            var batch = fetch.apply(request);
            rows.addAll(batch.items());
            if (rows.size() >= batch.totalElements() || batch.items().isEmpty()) return rows;
            request = request.next();
        }
    }

    public static <T> WorkflowPage<T> of(List<T> rows, int page, int size) {
        return new WorkflowPage<>(rows.stream().skip((long) page * size).limit(size).toList(),
                rows.size(), page, size);
    }
}
