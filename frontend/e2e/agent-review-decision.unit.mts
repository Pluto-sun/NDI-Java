import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { inlineRequire } from './inline-antd.mjs';
test('智能体评阅仅通过时显示认定金额', async () => {
  const result = await build({
    stdin: {
      contents: String.raw`
  import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
  import {DecisionForm} from './src/features/capabilities/ReviewDecision';
  for(const passed of ['否','是']){
    globalThis.reviewPassed=passed;globalThis.reviewStateIndex=0;
    const html=renderToStaticMarkup(<DecisionForm requestedAmount='100' action='review' close={()=>{}} save={async()=>{}} />);
    assert.equal(html.includes('认定金额（万元）'),passed==='是','认定金额仅在评阅通过时展示');
  }
`,
      resolveDir: frontendRoot,
      loader: 'tsx',
    },
    packages: 'external',
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    loader: { '.css': 'empty', '.svg': 'dataurl' },
    plugins: [
      {
        name: 'decision-form-boundaries',
        setup(b) {
          b.onResolve({ filter: /^react$/ }, (args) =>
            args.importer.endsWith('ReviewDecision.tsx')
              ? { path: 'state', namespace: 'test' }
              : undefined,
          );
          b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
            contents:
              'export * from "react";export const useState=(value)=>[globalThis.reviewStateIndex++===0?globalThis.reviewPassed:value,()=>{}];',
            loader: 'js',
            resolveDir: frontendRoot,
          }));
        },
      },
    ],
  });
  new Function('require', result.outputFiles[0].text)(inlineRequire());
});
