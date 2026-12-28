package com.pluto.ndi.formal.service;

import static com.pluto.ndi.formal.dto.FormalError.DENIED;

import com.pluto.ndi.formal.dto.FormalData.Filter;
import com.pluto.ndi.formal.dto.FormalData.Scope;
import com.pluto.ndi.formal.dto.FormalDeletion.Match;
import com.pluto.ndi.formal.dto.FormalDeletion.Preview;
import com.pluto.ndi.formal.mapper.FormalMapper;
import com.pluto.ndi.identity.service.IdentityDirectory;
import com.pluto.ndi.identity.service.ProjectDataScope;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;

@Service
public class FormalDeletionService {
    private final IdentityDirectory identity;
    private final FormalService formal;
    private final FormalMapper rows;
    private final FormalDeletionTickets tickets;

    FormalDeletionService(IdentityDirectory identity, FormalService formal, FormalMapper rows,
                          FormalDeletionTickets tickets) {
        this.identity = identity;
        this.formal = formal;
        this.rows = rows;
        this.tickets = tickets;
    }

    @Transactional(readOnly = true)
    public Preview preview(UUID actor, MultiValueMap<String, String> query) {
        var access = authorize(actor);
        var filter = FormalDeletionRules.filter(query);
        return tickets.preview(actor, filter, matches(access, filter));
    }

    private record Access(Scope view, ProjectDataScope delete) {}

    private Access authorize(UUID actor) {
        if (!identity.isSystemAdministrator(actor)) throw DENIED.error();
        return new Access(formal.sqlScope(formal.scope(actor, "projects:view")),
                formal.scope(actor, "projects:delete"));
    }

    private List<Match> matches(Access access, Filter filter) {
        var matches = rows.deletionMatches(filter, access.view());
        for (var row : matches) {
            if (!access.delete().contains(row.provinceId(), row.cityId())) throw DENIED.error();
        }
        return matches;
    }
}
