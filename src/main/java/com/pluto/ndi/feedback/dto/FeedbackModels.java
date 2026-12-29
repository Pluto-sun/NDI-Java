package com.pluto.ndi.feedback.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

public final class FeedbackModels {
    private FeedbackModels() {}
    private static final String STATES = "EVALUATING|ADOPTED|RESOLVED|REJECTED";
    private static final String TYPES = "BUG|SUGGESTION";

    public record Reservation(UUID id) {}
    public record Image(UUID id, String originalName) {}
    public record Feedback(UUID id, Instant submittedAt, String category, String content,
                           String status, String adminReply, List<Image> images) {}
    public record AdminFeedback(UUID id, Instant submittedAt, String category, String content,
                                String status, String adminReply, List<Image> images, long versionNo,
                                String displayName, String loginName, List<String> roleLabels,
                                String organizationScopeLabel, String pagePath, String userAgent) {}
    public record Results<T>(List<T> items, int page, int size, long totalElements, int totalPages) {}

    public record Submit(UUID uploadId, @NotNull @Pattern(regexp = TYPES) String category,
                         @NotBlank String content, String pagePath) {
        public Submit {
            if (content != null) content = content.strip();
        }

        @AssertTrue
        public boolean isContentValid() {
            if (content == null) return false;
            int length = content.codePointCount(0, content.length());
            return length >= 5 && length <= 2000;
        }
    }

    public record Upload(@NotBlank @Size(max = 255) String originalName, @NotNull String mediaType,
                         long byteSize, @NotNull @Pattern(regexp = "[0-9a-fA-F]{64}") String sha256Hex) {
        @AssertTrue
        public boolean isValidImage() {
            if (originalName == null || mediaType == null || byteSize < 1 || byteSize > 5242880) return false;
            var name = originalName.toLowerCase(Locale.ROOT);
            return switch (mediaType) {
                case "image/jpeg" -> name.endsWith(".jpg") || name.endsWith(".jpeg");
                case "image/png" -> name.endsWith(".png");
                case "image/webp" -> name.endsWith(".webp");
                default -> false;
            };
        }
    }

    public static final class Handle {
        @AssertTrue private boolean statusPresent;
        @Pattern(regexp = STATES) private String status;
        @NotNull @PositiveOrZero private Long versionNo;
        private boolean replyPresent;
        private String adminReply;

        @JsonSetter("status")
        public void setStatus(String value) {
            statusPresent = true;
            status = value;
        }

        @JsonSetter("versionNo")
        public void setVersionNo(Long value) { versionNo = value; }

        @JsonSetter("adminReply")
        public void setAdminReply(String value) {
            replyPresent = true;
            adminReply = value;
        }

        @AssertTrue
        public boolean isReplyValid() {
            return adminReply == null || adminReply.codePointCount(0, adminReply.length()) <= 1000;
        }

        public String status() { return status; }
        public long versionNo() { return versionNo; }
        public boolean replyPresent() { return replyPresent; }
        public String reply() { return adminReply == null || adminReply.isBlank() ? null : adminReply; }
    }

    public record Filter(String keyword, String category, String status, LocalDate from, LocalDate to) {
        private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");

        public Filter {
            if ((from != null && to != null && from.isAfter(to))
                    || (category != null && !category.matches(TYPES))
                    || (status != null && !status.matches("PENDING|" + STATES)))
                throw new IllegalArgumentException("筛选条件无效");
        }

        public Instant start() { return from == null ? null : from.atStartOfDay(SHANGHAI).toInstant(); }
        public Instant end() { return to == null ? null : to.plusDays(1).atStartOfDay(SHANGHAI).toInstant(); }
    }
}
