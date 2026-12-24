package com.pluto.ndi.formal.service;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AttributionBaselineTest {
    @Test void onlyCurrentConfirmedPairsSurviveAndNewForeignEntriesWarn() {
        UUID home=UUID.randomUUID(), other=UUID.randomUUID(), a=UUID.randomUUID(), b=UUID.randomUUID();
        var confirmed=Map.of(a,other);
        assertFalse(AttributionBaseline.compare(home,confirmed,Map.of(a,other,b,home)).conflict());
        assertTrue(AttributionBaseline.compare(home,confirmed,Map.of(a,other,b,other)).conflict());
        var moved=AttributionBaseline.compare(home,confirmed,Map.of(a,home));
        assertTrue(moved.retained().isEmpty());
        assertTrue(AttributionBaseline.compare(home,moved.retained(),confirmed).conflict());
        assertTrue(AttributionBaseline.compare(home,confirmed,Map.of()).retained().isEmpty());
    }
}
