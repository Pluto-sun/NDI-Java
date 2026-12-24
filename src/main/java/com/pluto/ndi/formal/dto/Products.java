package com.pluto.ndi.formal.dto;

import java.math.BigDecimal;
import java.util.stream.Stream;
import static java.util.Objects.requireNonNullElse;

public record Products(BigDecimal net5g, BigDecimal gewu, BigDecimal bigData, BigDecimal wangwu) {
    public Products {
        // 部分产品未填按零处理，全部为空则保留未签约语义。
        if (net5g != null || gewu != null || bigData != null || wangwu != null) {
            net5g = requireNonNullElse(net5g, BigDecimal.ZERO);
            gewu = requireNonNullElse(gewu, BigDecimal.ZERO);
            bigData = requireNonNullElse(bigData, BigDecimal.ZERO);
            wangwu = requireNonNullElse(wangwu, BigDecimal.ZERO);
        }
    }

    public BigDecimal total() { return net5g == null ? null : net5g.add(gewu).add(bigData).add(wangwu); }

    public BigDecimal checkedTotal(BigDecimal contract) {
        if (Stream.of(contract, net5g, gewu, bigData, wangwu).anyMatch(v -> v == null || v.signum() < 0
                || v.stripTrailingZeros().scale() > 2 || v.precision() - v.scale() > 16)
                || total().signum() <= 0 || total().compareTo(contract) > 0) throw FormalError.INVALID.error();
        return total();
    }
}
