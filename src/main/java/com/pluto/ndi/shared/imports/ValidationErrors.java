package com.pluto.ndi.shared.imports;

import com.pluto.ndi.shared.web.BusinessException;
import java.util.*;
import java.util.function.*;

/** 按字段顺序收集独立错误；依赖值无效时返回空值，由调用方跳过后续计算。 */
public final class ValidationErrors {
  public record Issue(String field, String message) {}

  private final LinkedHashSet<Issue> issues = new LinkedHashSet<>();

  public void add(String field, String message) {
    issues.add(new Issue(field, message));
  }

  public <T> T get(String field, Supplier<T> action) {
    try {
      return action.get();
    } catch (BusinessException | IllegalArgumentException failure) {
      add(field, failure.getMessage());
      return null;
    }
  }

  public List<Issue> issues() {
    return List.copyOf(issues);
  }

  public List<String> messages() {
    return issues.stream()
        .map(i -> i.message().startsWith(i.field()) ? i.message() : i.field() + i.message())
        .distinct()
        .toList();
  }

  public void throwIfAny(Function<String, BusinessException> factory) {
    if (!issues.isEmpty()) throw factory.apply(String.join("；", messages()));
  }
}
