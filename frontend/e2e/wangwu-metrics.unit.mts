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
  let grids = 0;
  let cards = 0;
  const interactive = /\b(?:href|onClick|onKeyDown|tabIndex|role|cursor|action)\s*[:=]/;
  function visit(node: ts.Node) {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(file) === 'KpiGrid') {
      grids++;
      const text = node.getText(file);
      assert.match(text, /items=\{kpiItems\}/);
      assert.doesNotMatch(text, interactive);
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText(file) === 'kpiItems' &&
      node.initializer &&
      ts.isConditionalExpression(node.initializer)
    ) {
      const items = node.initializer.whenTrue;
      assert.ok(ts.isArrayLiteralExpression(items));
      cards = items.elements.length;
      assert.doesNotMatch(items.getText(file), interactive);
      const token = items.elements.find((item) => item.getText(file).includes('累计 Token 总量'));
      assert.ok(token);
      assert.match(token.getText(file), /unit: Number\(data.tokenAmount\) >= 10000 \? '亿' : '万'/);
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.equal(grids, 1);
  assert.equal(cards, 4);
});
