import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('格物单删确认前不发请求且确认按钮可用', async () => {
  const result = await build({
    stdin: {
      contents: `
  import {renderToStaticMarkup} from 'react-dom/server';
  import {Children, isValidElement} from 'react';
  import assert from 'node:assert/strict';
  import {useBatchDelete} from './src/shared/ui/useBatchDelete';

  const device = {id:'selected', version:7, fields:{name:'private'}, deploymentId:'parent'};
  globalThis.window=globalThis;
  globalThis.sessionStorage={getItem:()=>null};
  let requests = 0;
  globalThis.fetch=async () => { requests++; return Response.json({code:'OK',data:1}); };
  function findConfirm(tree) {
    for(const node of Children.toArray(tree)){
      if(!isValidElement(node))continue;
      if(node.props.open && node.props.okText==='确认删除')return node;
      const found=findConfirm(node.props.children);
      if(found)return found;
    }
  }

  let confirm;
  function Detail(){
    const deletion=useBatchDelete(true,'GEWU_DEVICE','selected',[device,{id:'other',version:8}],()=>{},true);
    if(!deletion.feedback)deletion.deleteOne(device);
    else confirm=findConfirm(deletion.feedback);
    return null;
  }
  renderToStaticMarkup(<Detail/>);
  assert.equal(requests,0);
  assert.equal(confirm.props.okDisabled,false);
  assert.equal(confirm.props.submitting,false);
 `,
      loader: 'tsx',
      resolveDir: frontendRoot,
    },
    loader: { '.css': 'empty' },
    platform: 'node',
    packages: 'external',
    bundle: true,
    write: false,
    jsx: 'automatic',
  });
  execFileSync(process.execPath, [], {
    cwd: frontendRoot,
    input: result.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
});
