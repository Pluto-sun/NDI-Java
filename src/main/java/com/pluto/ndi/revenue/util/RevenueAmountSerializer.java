package com.pluto.ndi.revenue.util;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import java.io.IOException;
import java.math.BigDecimal;

/** Preserve decimals even for values whose BigDecimal.toString() uses an exponent. */
public class RevenueAmountSerializer extends JsonSerializer<BigDecimal> {
    public static String plain(BigDecimal amount) {
        return amount.stripTrailingZeros().toPlainString();
    }

    @Override
    public void serialize(BigDecimal amount, JsonGenerator output, SerializerProvider provider) throws IOException {
        output.writeString(plain(amount));
    }
}
