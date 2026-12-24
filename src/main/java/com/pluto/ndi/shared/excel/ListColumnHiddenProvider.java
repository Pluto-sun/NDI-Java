package com.pluto.ndi.shared.excel;

import java.util.Set;

/** 只读查询台账全局隐藏列，避免 shared/excel 反向依赖 administration 模块。 */
public interface ListColumnHiddenProvider {
    Set<String> hiddenFields(String listId);
}
