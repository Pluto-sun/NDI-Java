package com.pluto.ndi.formal.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pluto.ndi.formal.dto.FormalData.Filter;
import com.pluto.ndi.formal.dto.FormalDeletion.Match;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.util.LinkedMultiValueMap;

class FormalDeletionTest {
    @Test void requiresOneExactTextConfirmationAndNonblankStringToken() {
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        var valid = "{\"token\":\"abc\",\"confirmation\":\"确认删除\"}";
        assertEquals("abc", FormalDeletionRules.confirmation(json, valid.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        for (var invalid : List.of(valid + "{}", valid.replace("确认删除", "确认删除 "),
                valid.replace("\"abc\"", "123"), valid.replace("abc", " "),
                valid.replace("{", "{\"confirmation\":\"no\","))) {
            assertThrows(BusinessException.class, () -> FormalDeletionRules.confirmation(json,
                    invalid.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        }
    }

    @Test void changingReferenceOrOwnershipWithoutVersionInvalidatesTicket() {
        when(clock.instant()).thenReturn(Instant.EPOCH);
        var selected = row(1, "未计收", false);
        var query = filter("a");
        var ticket = tickets.take(actor, query, tickets.preview(actor, query, List.of(selected)).token());
        for (var changed : List.of(
                new Match(actor, "NEW", actor, null, 1, "未计收", false, false),
                new Match(actor, "REF", actor, actor, 1, "未计收", false, false))) {
            var error = assertThrows(BusinessException.class, () -> tickets.verify(ticket, List.of(changed)));
            assertEquals("FORMAL_PREVIEW_EXPIRED", error.errorCode().code());
        }
    }

    @Test
    void emptyOrBlankSelectionIsRejectedButFalseCounts() {
        var query = new LinkedMultiValueMap<String, String>();
        query.add("keyword", "  ");
        query.add("products", " ");
        query.add("page", "1");
        assertThrows(BusinessException.class, () -> FormalDeletionRules.filter(query));
        query.add("benchmark", "false");
        assertEquals(false, FormalDeletionRules.filter(query).benchmark());
    }

    @Test void productsAreCanonicalAndTextRetainsListSemantics() {
        var query = new LinkedMultiValueMap<String, String>();
        query.add("keyword", " hello ");
        query.add("products", "WANGWU,GEWU");
        query.add("products", "GEWU");
        var filter = FormalDeletionRules.filter(query);
        assertEquals(List.of("GEWU", "WANGWU"), filter.products());
        assertEquals(" hello ", filter.keyword());
        for (var key : List.of("products", "keyword", "numberStatus", "revenueStatus", "signYear",
                "provinceId", "attributionConflict")) {
            var bad = query.deepCopy();
            bad.add(key, "invalid");
            assertThrows(BusinessException.class, () -> FormalDeletionRules.filter(bad));
        }
    }

    private final UUID actor = UUID.randomUUID();
    private final Clock clock = mock(Clock.class);
    private final FormalDeletionTickets tickets = new FormalDeletionTickets(clock);

    private Match row(long version, String status, boolean pending) {
        return new Match(actor, "REF", actor, null, version, status, pending, false);
    }

    private Filter filter(String keyword) {
        var query = new LinkedMultiValueMap<String, String>();
        query.add("keyword", keyword);
        return FormalDeletionRules.filter(query);
    }

    @Test void ticketBindsActorFilterAndOrderedSnapshotUntilExactly300Seconds() {
        var a = row(1, "未计收", false);
        var b = new Match(UUID.randomUUID(), "B", actor, null, 1, "未计收", false, false);
        when(clock.instant()).thenReturn(Instant.EPOCH);
        var preview = tickets.preview(actor, filter("a"), List.of(a, b));
        assertEquals(Instant.EPOCH.plusSeconds(300), preview.expiresAt());
        var expiring = tickets.preview(actor, filter("a"), List.of(a));
        when(clock.instant()).thenReturn(Instant.EPOCH.plusSeconds(299));
        assertThrows(BusinessException.class, () -> tickets.take(UUID.randomUUID(), filter("a"), preview.token()));
        assertThrows(BusinessException.class, () -> tickets.take(actor, filter("b"), preview.token()));
        var ticket = tickets.take(actor, filter("a"), preview.token());
        tickets.verify(ticket, List.of(b, a));
        for (var changed : List.of(row(2, "未计收", false), row(1, "部分计收", false), row(1, "未计收", true))) {
            assertThrows(BusinessException.class, () -> tickets.verify(ticket, List.of(b, changed)));
        }
        assertThrows(BusinessException.class, () -> tickets.verify(ticket, List.of(a)));
        when(clock.instant()).thenReturn(Instant.EPOCH.plusSeconds(300));
        assertThrows(BusinessException.class, () -> tickets.verify(ticket, List.of(a, b)));
        assertThrows(BusinessException.class, () -> tickets.take(actor, filter("a"), expiring.token()));
    }

    @Test void concurrentConsumptionHasOneWinner() throws Exception {
        when(clock.instant()).thenReturn(Instant.EPOCH);
        var preview = tickets.preview(actor, filter("a"), List.of(row(1, "未计收", false)));
        var barrier = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<Boolean> attempt = () -> {
                barrier.await(5, TimeUnit.SECONDS);
                try {
                    tickets.take(actor, filter("a"), preview.token());
                    return true;
                } catch (BusinessException e) {
                    assertEquals("FORMAL_PREVIEW_EXPIRED", e.errorCode().code());
                    return false;
                }
            };
            var results = pool.invokeAll(List.of(attempt, attempt));
            assertNotEquals(results.getFirst().get(), results.getLast().get());
        }
    }

    @Test void eitherRestrictionAloneBlocksIssuance() {
        for (var blocked : List.of(row(1, "计收完成", false), row(1, "未计收", true))) {
            var preview = tickets.preview(actor, filter("a"), List.of(blocked));
            assertNull(preview.token());
            assertNull(preview.expiresAt());
        }
    }

    @Test void oldestTicketIsEvictedAtCapacity() {
        when(clock.instant()).thenReturn(Instant.EPOCH);
        var rows = List.of(row(1, "未计收", false));
        var first = tickets.preview(actor, filter("a"), rows);
        for (int i = 0; i < 256; i++) tickets.preview(actor, filter("a"), rows);
        assertThrows(BusinessException.class, () -> tickets.take(actor, filter("a"), first.token()));
    }
}
