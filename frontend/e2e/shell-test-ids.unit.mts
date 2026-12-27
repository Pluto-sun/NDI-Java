import { build, frontendRoot } from './support/unitBuild.mts';
import { createRequire } from 'node:module';
import { createElement as h } from 'react';

const require = createRequire(import.meta.url);
const antd = require('antd');
// Inline portal slots for server rendering. Use the actual Ant buttons and controls.
const overlays = {
  Drawer: ({ extra, children, footer }) => h('div', null, extra, children, footer),
  Modal: ({ children, footer, okButtonProps, cancelButtonProps, modalRender }) => {
    const content = h(
      'div',
      null,
      children,
      footer === undefined
        ? h('div', null, h(antd.Button, okButtonProps), h(antd.Button, cancelButtonProps))
        : footer,
    );
    return modalRender ? modalRender(content) : content;
  },
};
const result = await build({
  stdin: {
    contents: `
      import assert from 'node:assert/strict';
      import {test} from 'node:test';
      import {renderToStaticMarkup} from 'react-dom/server';
      import {Button, Space} from 'antd';
      import {FilterForm} from './src/shared/ui/FilterForm';
      import {LedgerPageShell} from './src/shared/ui/LedgerPageShell';
      import {LedgerPagination} from './src/shared/ui/LedgerPagination';
      import {DetailDrawerShell, FormModalShell, FormFooter} from './src/shared/ui/OverlayShell';

      function pagination(root){return [root,...['next','page-1','page-2','prev','size'].map(id=>root+'-'+id)]}
      function ids(node) {
        return [...renderToStaticMarkup(node).matchAll(/data-testid="([^"]+)"/g)].map(m => m[1]).sort();
      }
      const items = ['a','b','c','d'].map(name=>({name,label:name,type:'input'}));
      const page = {label:'台账',page:0,pageSize:20,totalElements:40};
      for (const prefix of [undefined,'My Orders']) {
        test('shell IDs '+(prefix ?? 'defaults'),()=>{
          const props = {testIdPrefix:prefix};
          const p = fallback => prefix ? 'my-orders' : fallback;
          assert.deepEqual(ids(<FilterForm {...props} items={items}/>),
            ['field-a','field-b','field-c','form','query-btn','reset-btn','toggle-btn'].map(id=>p('filter')+'-'+id));
          assert.deepEqual(ids(<LedgerPageShell {...props} pagination={<LedgerPagination {...page}/>}>rows</LedgerPageShell>),
            [...pagination(p('ledger')+'-pagination'),p('ledger')+'-table']);
          assert.deepEqual(ids(<DetailDrawerShell {...props} open extra={<Space><Button>编辑</Button></Space>}
            footer={<FormFooter form="record" submit="保存"/>}/>),
            [p('detail')+'-drawer',p('drawer')+'-edit-btn',p('drawer')+'-save-btn',p('drawer')+'-cancel-btn'].sort());
          assert.deepEqual(ids(<FormModalShell {...props} open/>),
            [p('form')+'-modal',p('modal')+'-submit-btn',p('modal')+'-cancel-btn'].sort());
        });
      }
      test('explicit identifiers survive prefixes and custom action slots',()=>{
        const props={testIdPrefix:'order','data-testid':'old-root'};
        assert.deepEqual(ids(<LedgerPagination {...page} {...props}/>),pagination('old-root'));
        assert.deepEqual(ids(<LedgerPageShell {...props}>rows</LedgerPageShell>),['old-root','order-table']);
        assert.deepEqual(ids(<FilterForm {...props} items={[{...items[0],'data-testid':'old-field'}]}/>),
          ['old-field','old-root','order-query-btn','order-reset-btn']);
        assert.deepEqual(ids(<DetailDrawerShell {...props} open extra={<Button data-testid="old-edit">编辑</Button>}
          footer={<><Button>取消</Button><Button htmlType="submit">完成</Button></>}/>),
          ['old-edit','old-root','order-cancel-btn','order-save-btn']);
        assert.deepEqual(ids(<FormModalShell {...props} open footer={<Space><Button>取消</Button>
          <Button data-testid="old-submit" htmlType="submit">提交</Button></Space>}/>),
          ['old-root','old-submit','order-cancel-btn']);
      });
    `,
    resolveDir: frontendRoot,
    loader: 'tsx',
  },
  packages: 'external',
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  loader: { '.css': 'empty' },
  jsx: 'automatic',
});
new Function('require', result.outputFiles[0].text)((name) =>
  name === 'antd' ? { ...antd, ...overlays } : require(name),
);
