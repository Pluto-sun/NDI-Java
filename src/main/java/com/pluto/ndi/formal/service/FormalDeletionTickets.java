package com.pluto.ndi.formal.service;

import static com.pluto.ndi.formal.dto.FormalError.*;

import com.pluto.ndi.formal.dto.FormalData.Filter;
import com.pluto.ndi.formal.dto.FormalDeletion.Match;
import com.pluto.ndi.formal.dto.FormalDeletion.Preview;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
final class FormalDeletionTickets {
    record Ticket(UUID actor, Filter filter, Instant expires, String digest) {}

    private final LinkedHashMap<String, Ticket> tickets = new LinkedHashMap<>();
    private final Clock clock;

    FormalDeletionTickets(Clock clock) {
        this.clock = clock;
    }

    Preview preview(UUID actor, Filter filter, List<Match> rows) {
        long completed = rows.stream().filter(row -> "计收完成".equals(row.revenueStatus())).count();
        long pending = rows.stream().filter(Match::pending).count();
        if (rows.isEmpty() || completed > 0 || pending > 0) {
            return new Preview(rows.size(), completed, pending, null, null);
        }
        if (rows.stream().anyMatch(Match::activeAlias)) throw CONFLICT.error();
        var digest = digest(rows);
        var token = UUID.randomUUID().toString();
        synchronized (tickets) {
            var now = clock.instant();
            tickets.values().removeIf(t -> !now.isBefore(t.expires()));
            if (tickets.size() >= 256) tickets.pollFirstEntry();
            var ticket = new Ticket(actor, filter, now.plusSeconds(300), digest);
            tickets.put(token, ticket);
            return new Preview(rows.size(), 0, 0, token, ticket.expires());
        }
    }

    Ticket take(UUID actor, Filter filter, String token) {
        synchronized (tickets) {
            var ticket = tickets.get(token);
            if (ticket == null || !ticket.actor().equals(actor) || !ticket.filter().equals(filter)
                    || !clock.instant().isBefore(ticket.expires())) throw PREVIEW_EXPIRED.error();
            return tickets.remove(token);
        }
    }

    void verify(Ticket ticket, List<Match> rows) {
        if (!ticket.digest().equals(digest(rows)) || !clock.instant().isBefore(ticket.expires())) {
            throw PREVIEW_EXPIRED.error();
        }
        if (rows.stream().anyMatch(Match::activeAlias)) throw CONFLICT.error();
    }

    private static String digest(List<Match> rows) {
        try {
            var hash = MessageDigest.getInstance("SHA-256");
            rows.stream().sorted(Comparator.comparing(Match::id)).forEach(row -> {
                // Prefix variable-width text with its length to keep record boundaries unambiguous.
                String status = row.revenueStatus();
                String entry = row.id() + ":" + row.version() + ":" + row.pending() + ":"
                        + row.provinceId() + ":" + row.cityId() + ":" + row.refNo().length() + ":" + row.refNo() + ":"
                        + status.length() + ":" + status;
                hash.update(entry.getBytes(StandardCharsets.UTF_8));
            });
            return HexFormat.of().formatHex(hash.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
