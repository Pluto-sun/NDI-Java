package com.pluto.ndi.identity.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.pluto.ndi.identity.service.IdentityUserView;
import java.util.List;

public record CurrentIdentity(@JsonUnwrapped IdentityUserView account, List<String> permissions) {}
