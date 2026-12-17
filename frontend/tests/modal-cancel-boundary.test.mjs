import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
const result = await build({
  stdin: {
    contents: String.raw`
    import assert from 'node:assert/strict';
    import { Modal } from './src/shared/ui/Modal';
    globalThis.document={body:{}};
    for(const busy of [false,true]) {
      let closed=0, stopped=false, prevented=false;
      const dialog=Modal({title:'截图预览',children:null,busy,onClose(){closed++}});
      dialog.props.onCancel({preventDefault(){prevented=true},stopPropagation(){stopped=true}});
      assert.equal(stopped,true,'Escape cancellation must not reach the parent ledger dialog');
      assert.equal(prevented,true);
      assert.equal(closed,busy?0:1);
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
  plugins: [
    {
      name: 'native-event-boundaries',
      setup(b) {
        b.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: 'jsx', namespace: 'test' }));
        b.onResolve({ filter: /^react$/ }, () => ({ path: 'hooks', namespace: 'test' }));
        b.onResolve({ filter: /^react-dom$/ }, () => ({ path: 'portal', namespace: 'test' }));
        b.onLoad({ filter: /.*/, namespace: 'test' }, ({ path }) => ({
          contents:
            path === 'jsx'
              ? 'export const jsx=(type,props)=>({type,props}); export const jsxs=jsx;'
              : path === 'hooks'
                ? 'export const useRef=()=>({current:null});export const useLayoutEffect=()=>{};'
                : 'export const createPortal=(children)=>children;',
          loader: 'js',
        }));
      },
    },
  ],
});
execFileSync(process.execPath, [], {
  input: result.outputFiles[0].text,
  stdio: ['pipe', 'inherit', 'inherit'],
});
console.log('Nested modal Escape preserves the parent dialog.');
