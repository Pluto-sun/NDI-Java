import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';

const styles = postcss.parse(readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8'));
for (const domain of ['project', 'production', 'revenue']) {
  test(domain + ' 矮屏列表保留面板和表格最小高度', () => {
    const heights = {};
    styles.walkRules((rule) => {
      if (!rule.selector.includes('.' + domain + '-list-page')) return;
      for (const part of ['.panel', '.ledger-table-scroll']) {
        if (
          rule.selector.endsWith(part) ||
          rule.selector.endsWith(part + ':has(.personalized-table)')
        ) {
          rule.walkDecls('min-height', (decl) => {
            heights[part] = parseFloat(decl.value);
          });
        }
      }
    });
    assert.ok(heights['.panel'] >= 480);
    assert.ok(heights['.ledger-table-scroll'] >= 320);
  });
}

// 评审视图组的实际计算边距由 e2e/pack2-antd-health.spec.ts 在三视口断言。
