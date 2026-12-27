import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('格物设备确认后仅提交选中记录版本', async () => {
  const result = await build({
    stdin: {
      contents: `
  import {renderToStaticMarkup} from 'react-dom/server';
  import {Children, isValidElement} from 'react';
  import assert from 'node:assert/strict';
  import {useBatchDelete} from './src/shared/ui/useBatchDelete';

  const device = {id:'selected', version:7, fields:{name:'private'}, deploymentId:'parent'};
  const sent=[];
  globalThis.window=globalThis;
  globalThis.sessionStorage={getItem:()=>null};
  globalThis.fetch=async (path, init)=>{
    sent.push({path,method:init.method,body:JSON.parse(init.body)});
    return Response.json({code:'OK',data:1});
  };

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
  assert.equal(sent.length,0);
  assert.equal(confirm.props.okDisabled,false);
  assert.equal(confirm.props.submitting,false);
  confirm.props.onOk();
  assert.deepEqual(sent,[{path:'/api/v1/record-deletions/GEWU_DEVICE', method:'POST',
    body:{records:[{id:'selected', version:7}]}}]);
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
