import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

test('万悟四卡只读，不传入链接、点击动作或交互样式', () => {
  const source = readFileSync(
    new URL('../src/features/wangwu-cockpit/WangwuCockpit.tsx', import.meta.url),
    'utf8',
  );
  const file = ts.createSourceFile(
    'WangwuCockpit.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let indicators = 0;
  function visit(node: ts.Node) {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(file) === 'Indicators') {
      indicators++;
      const text = node.getText(file);
      assert.doesNotMatch(text, /\b(?:href|onClick|onKeyDown|tabIndex|role|cursor|action)\s*[:=]/);
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.equal(indicators, 1);
});
