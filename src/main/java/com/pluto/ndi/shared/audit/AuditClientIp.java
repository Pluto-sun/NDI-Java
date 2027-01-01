package com.pluto.ndi.shared.audit;

import java.net.InetAddress;
import java.net.UnknownHostException;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

final class AuditClientIp {
    private AuditClientIp() {}

    // 入口 Nginx 必须覆盖客户端转发头。首段无效时不信任链里的其他值。
    static String current() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes)) return null;
        var request = attributes.getRequest();
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null) {
            int comma = forwarded.indexOf(',');
            String first = literal(comma < 0 ? forwarded : forwarded.substring(0, comma));
            if (first != null) return first;
        }
        String real = literal(request.getHeader("X-Real-IP"));
        return real != null ? real : literal(request.getRemoteAddr());
    }

    private static String literal(String raw) {
        if (raw == null) return null;
        String ip = raw.strip();
        if (ip.isEmpty() || ip.length() > 45) return null;
        if (ip.indexOf('.') >= 0) {
            String[] octets = ip.substring(ip.lastIndexOf(':') + 1).split("\\.", -1);
            if (octets.length != 4) return null;
            for (String part : octets) {
                if (!part.matches("0|[1-9][0-9]{0,2}") || Integer.parseInt(part) > 255) return null;
            }
            if (!ip.contains(":")) return ip;
        }
        // 仅带冒号的 IPv6 字面量进入 JDK 解析器，排除主机名、方括号和 zone ID，禁止 DNS。
        if (!ip.contains(":") || !ip.matches("[0-9a-fA-F:.]+")) return null;
        try {
            InetAddress.getByName(ip);
            return ip;
        } catch (UnknownHostException invalid) {
            return null;
        }
    }
}
