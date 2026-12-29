import test from 'node:test';
import assert from 'node:assert/strict';
import { createInlineChange } from '../src/shared/ui/inlineChange.ts';
test('单行保存锁定，冲突恢复受控值并提示，允许重新清空', async () => {
  const changes: (string | null | undefined)[] = [];
  const errors: string[] = [];
  const change = createInlineChange<string>(
    (v) => changes.push(v),
    (error) => errors.push(error),
  );
  let reject!: (e: Error) => void;
  const pending = change('B', () => new Promise<void>((_, fail) => (reject = fail)));
  await change('C', async () => {
    assert.fail('重复提交');
  });
  assert.deepEqual(changes, ['B']);
  reject(new Error('版本冲突'));
  await pending;
  assert.deepEqual(changes, ['B', undefined]);
  assert.deepEqual(errors, ['版本冲突']);
  await change(null, async () => {});
  assert.deepEqual(changes, ['B', undefined, null, undefined]);
});

import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('空值显示默认占位，受控原值正常显示，支持禁用', async () => {
  const bundle = await build({
    stdin: {
      contents: `
 import {renderToStaticMarkup} from 'react-dom/server';
 import {InlineAsyncSelect} from './src/shared/ui/InlineAsyncSelect';
 import assert from 'node:assert/strict';
 const render=(value,disabled=false)=>renderToStaticMarkup(<InlineAsyncSelect value={value} disabled={disabled} options={[{value:'A',label:'原值'}]} aria-label="选择" data-testid="demo-select-input" onSave={async()=>{}}/>);
 assert.match(render(null),/请选择/);
 assert.match(render('A'),/原值/);
 assert.match(render('A',true),/disabled=""/);
 `,
      loader: 'tsx',
      resolveDir: frontendRoot,
    },
    bundle: true,
    write: false,
    platform: 'node',
    jsx: 'automatic',
  });
  execFileSync(process.execPath, [], {
    cwd: frontendRoot,
    input: bundle.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
});
