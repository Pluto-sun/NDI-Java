package com.pluto.ndi.shared.security;

import java.util.UUID;

public interface SystemAdminAccess {
    boolean isSystemAdministrator(UUID actorId);
}
