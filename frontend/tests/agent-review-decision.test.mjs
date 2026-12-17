import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const result = await build({
  stdin: {
    contents: String.raw`
  import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
  import {DecisionForm} from './src/features/capabilities/AgentReviewPages';
  for(const passed of ['否','是']){
    globalThis.reviewPassed=passed;globalThis.reviewStateIndex=0;
    const html=renderToStaticMarkup(<DecisionForm requestedAmount='100' action='review' close={()=>{}} save={async()=>{}} />);
    assert.equal(html.includes('认定金额（万元）'),passed==='是','认定金额仅在评阅通过时展示');
  }
`,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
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
        b.onLoad({ filter: /AgentReviewPages.tsx$/ }, async ({ path }) => ({
          contents: (await readFile(path, 'utf8')) + '\nexport {DecisionForm};',
          loader: 'tsx',
          resolveDir: process.cwd() + '/src/features/capabilities',
        }));
        b.onResolve({ filter: /^react$/ }, (args) =>
          args.importer.endsWith('AgentReviewPages.tsx')
            ? { path: 'state', namespace: 'test' }
            : undefined,
        );
        b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          contents:
            'export * from "react";export const useState=(value)=>[globalThis.reviewStateIndex++===0?globalThis.reviewPassed:value,()=>{}];',
          loader: 'js',
          resolveDir: process.cwd(),
        }));
        b.onLoad({ filter: /[/\\]ui[/\\]Modal.tsx$/ }, () => ({
          contents:
            'import React from "react";export const Modal=({children})=><div>{children}</div>;',
          loader: 'tsx',
          resolveDir: process.cwd(),
        }));
      },
    },
  ],
});
execFileSync(process.execPath, [], {
  input: result.outputFiles[0].text,
  stdio: ['pipe', 'inherit', 'inherit'],
});
console.log('Agent review amount visibility follows the decision.');
