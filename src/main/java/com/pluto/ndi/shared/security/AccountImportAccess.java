package com.pluto.ndi.shared.security;

import java.util.UUID;

public interface AccountImportAccess {
    boolean canImportAccounts(UUID actor);
}
