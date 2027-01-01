package com.pluto.ndi.shared.audit;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.TextNode;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/** 写入和历史详情共用。按序列化后的字段名检查，包括 DTO、数组和字符串内的 JSON。 */
public final class AuditSanitizer {
    private static final Pattern KEY = Pattern.compile(
            "password|passwd|pwd|hash|cookie|session|csrf|xsrf|token|secret|credential|authorization|"
            + "signature|presign|signedurl|accesskey|apikey|privatekey|publickey|signkey|signingkey|encryptionkey|"
            + "密码|口令|密钥|秘钥|凭证|令牌|签名链接|会话");
    private static final Pattern VALUE = Pattern.compile(
            "(?iu)\\b(?:bearer|basic)\\s+|-----BEGIN .*KEY|\\$2[aby]\\$|eyJ[\\w-]+\\.[\\w-]+\\.[\\w-]+|"
            + "(?:pass[ _-]?word|passwd|pwd|cookie|session(?:id)?|csrf|token|authorization|secret|credential|"
            + "signature|hash|x-amz-\\w+|(?:api|access|private|public|sign|signing|encryption|secret)[ _-]?key|密码|密钥|令牌)[\\s\"']*[:=]");
    private static final TextNode MASK = TextNode.valueOf("***");
    private final ObjectMapper json;

    public AuditSanitizer(ObjectMapper json) { this.json = json; }

    public String detail(Object input) {
        try {
            var source = json.readTree(json.writeValueAsBytes(input));
            var result = new Traversal().clean(source, 0);
            if (!result.isObject()) return "{}";
            var encoded = json.writeValueAsString(result);
            return encoded.getBytes(StandardCharsets.UTF_8).length <= 32768 ? encoded : "{\"truncated\":true}";
        } catch (java.io.IOException failure) {
            throw new IllegalStateException("操作审计无法序列化", failure);
        }
    }

    private static boolean sensitiveText(String value) {
        if (value.length() > 65536) return true;
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFKC);
        if (VALUE.matcher(normalized).find()) return true;
        // 处理带引号、分隔符及混合大小写的内嵌赋值，避免摘要或目标字段绕过对象检查。
        if (!normalized.contains(":") && !normalized.contains("=")) return false;
        String compact = normalized.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9一-龥:=]", "");
        return VALUE.matcher(compact).find();
    }

    public static String text(String value, int max) {
        if (value == null) return null;
        if (sensitiveText(value)) return "***";
        return value.codePointCount(0, value.length()) <= max ? value : value.substring(0, value.offsetByCodePoints(0, max));
    }

    private final class Traversal {
        private int remaining = 512;

        JsonNode clean(JsonNode node, int depth) {
            if (depth >= 10 || --remaining < 0) return MASK;
            if (node.isObject()) {
                var out = json.createObjectNode();
                for (var entry : node.properties()) {
                    if (remaining <= 0 || out.size() >= 100) { out.put("truncated", true); break; }
                    String key = entry.getKey();
                    if (key.length() > 128 || sensitiveText(key)) continue;
                    String compact = Normalizer.normalize(key, Normalizer.Form.NFKC)
                            .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9一-龥]", "");
                    out.set(key, KEY.matcher(compact).find() || compact.equals("key") ? MASK : clean(entry.getValue(), depth + 1));
                }
                return out;
            }
            if (node.isArray()) {
                var out = json.createArrayNode();
                for (var item : node) {
                    if (out.size() >= 20 || remaining <= 0) { out.add(MASK); break; }
                    out.add(clean(item, depth + 1));
                }
                return out;
            }
            if (!node.isTextual()) return node;
            String value = node.textValue().strip();
            if (value.startsWith("{") || value.startsWith("[") || value.startsWith("\"")) {
                try {
                    JsonNode nested = json.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readTree(value);
                    return clean(nested, depth + 1);
                } catch (JsonProcessingException ignored) {
                    return MASK;
                }
            }
            return TextNode.valueOf(text(node.textValue(), 1024));
        }
    }
}
