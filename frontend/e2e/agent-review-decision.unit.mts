import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { inlineRequire } from './inline-antd.mjs';
test('智能体评阅通过时显示认定金额', async () => {
  const result = await build({
    stdin: {
      contents: String.raw`
  import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
  import {DecisionForm} from './src/features/capabilities/ReviewDecision';
  const html=renderToStaticMarkup(<DecisionForm requestedAmount='100' action='review' close={()=>{}} save={async()=>{}} />);
  assert.ok(html.includes('认定金额（万元）'));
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
              'export * from "react";let first=true; export const useState=value=>[first ? (first=false, "是") : value,()=>{}];',
            loader: 'js',
            resolveDir: frontendRoot,
          }));
        },
      },
    ],
  });
  new Function('require', result.outputFiles[0].text)(inlineRequire());
});
