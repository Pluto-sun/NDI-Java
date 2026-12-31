import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('嵌套弹窗忙闲状态下的 Escape 边界', async () => {
  const result = await build({
    stdin: {
      contents: String.raw`
    import assert from 'node:assert/strict';
    import { AppModal } from './src/shared/ui/AppModal';

    for(const busy of [false,true]) {
      let closed=0, stopped=false, prevented=false;
      const dialog=AppModal({open:true,title:'截图预览',children:null,maskClosable:true,submitting:busy,onCancel(){closed++}});
      assert.equal(dialog.props.keyboard,!busy);assert.equal(dialog.props.mask.closable,!busy);
      dialog.props.onCancel({preventDefault(){prevented=true},stopPropagation(){stopped=true}});
      assert.equal(stopped,true,'Escape cancellation must not reach the parent ledger dialog');
      assert.equal(prevented,true);
      assert.equal(closed,busy?0:1);
    }
  `,
      resolveDir: frontendRoot,
      loader: 'tsx',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    packages: 'external',
  });
  execFileSync(process.execPath, [], {
    cwd: frontendRoot,
    input: result.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  console.log('Nested modal Escape preserves the parent dialog.');
});
