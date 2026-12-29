package com.pluto.ndi.feedback;

import static org.assertj.core.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pluto.ndi.feedback.dto.FeedbackModels.*;
import com.pluto.ndi.shared.web.SafeText;
import jakarta.validation.Validation;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class FeedbackRulesTest {
    @Test
    void auxiliaryTextPreservesCodePoints() {
        assertThat(SafeText.truncate(null, 255)).isNull();
        var path = "界".repeat(254) + "🚀";
        assertThat(SafeText.truncate(path, 255)).isEqualTo(path);
        assertThat(SafeText.truncate(path + "extra", 255)).isEqualTo(path);
        assertThat(SafeText.truncate("a".repeat(513), 512)).hasSize(512);
    }

    @Test
    void inlineUpdateDistinguishesAbsentFromClearedReply() throws Exception {
        var json = new ObjectMapper();
        var inline = json.readValue("{\"status\":null,\"versionNo\":0}", Handle.class);
        assertThat(inline.replyPresent()).isFalse();
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            assertThat(validator.validate(inline)).isEmpty();
            assertThat(validator.validate(json.readValue("{\"versionNo\":0}", Handle.class))).isNotEmpty();
            assertThat(validator.validate(json.readValue("{\"status\":\"PENDING\",\"versionNo\":0}", Handle.class))).isNotEmpty();
            var oversized = new Handle();
            oversized.setStatus("ADOPTED");
            oversized.setVersionNo(0L);
            oversized.setAdminReply("文".repeat(1001));
            assertThat(validator.validate(oversized)).isNotEmpty();
            assertThat(validator.validate(new Submit(null, "BUG", "文".repeat(2001), null))).isNotEmpty();
            for (String value : new String[]{"null", "\"   \""}) {
                var detail = json.readValue("{\"status\":\"ADOPTED\",\"versionNo\":1,\"adminReply\":" + value + "}", Handle.class);
                assertThat(detail.replyPresent()).isTrue();
                assertThat(detail.reply()).isNull();
            }
            assertThat(validator.validate(new Submit(null, "BUG", "  1234  ", null))).isNotEmpty();
            assertThat(validator.validate(new Submit(null, "BUG", "  12345  ", "x".repeat(999)))).isEmpty();
        }
    }

    @Test
    void shanghaiRangeIncludesLastDay() {
        var day = LocalDate.parse("2026-12-29");
        var filter = new Filter(null, null, "PENDING", day, day);
        assertThat(filter.start()).isEqualTo("2026-12-28T16:00:00Z");
        assertThat(filter.end()).isEqualTo("2026-12-29T16:00:00Z");
        assertThatThrownBy(() -> new Filter(null, null, null, day, day.minusDays(1)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void acceptsOnlyMatchingImagesWithinFiveMiB() {
        var hash = "a".repeat(64);
        assertThat(new Upload("shot.WEBP", "image/webp", 5242880, hash).isValidImage()).isTrue();
        assertThat(new Upload("shot.jpg", "image/jpeg", 5242881, hash).isValidImage()).isFalse();
        assertThat(new Upload("shot.jpg", "image/png", 1, hash).isValidImage()).isFalse();
        assertThat(new Upload("shot.pdf", "application/pdf", 1, hash).isValidImage()).isFalse();
    }
}
