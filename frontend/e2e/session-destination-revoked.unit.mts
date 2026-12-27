import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('恢复已撤权或删除的详情只查一次并回首页', async () => {
  const result = await build({
    stdin: {
      contents: String.raw`
  import assert from 'node:assert/strict';import {rememberLogout,takeLogoutDestination,resumeDestination,home} from './src/app/sessionDestination';
  assert.equal(home,'/projects');
  const storage=new Map();globalThis.sessionStorage={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)??null,removeItem:k=>storage.delete(k)};
  globalThis.window={location:{origin:'http://127.0.0.1:15173'}};
  for(const status of [403,404]){
    globalThis.detailFailure=status;globalThis.detailReads=0;
    const path='/opportunities/44444444-4444-4444-8444-444444444444';
    rememberLogout('user',path);const saved=takeLogoutDestination();assert.equal(saved.path,path);assert.equal(takeLogoutDestination(),null);
    assert.equal(await resumeDestination({roleCodes:['SYSTEM_ADMIN'],permissions:['opportunities:view']},saved.path),home);
    assert.equal(globalThis.detailReads,1,'Saved inaccessible detail must actually be checked, not silently replaced by a list fixture');
  }
`,
      resolveDir: frontendRoot,
      loader: 'tsx',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    loader: { '.css': 'empty', '.svg': 'dataurl' },
    plugins: [
      {
        name: 'project-api',
        setup(b) {
          b.onLoad({ filter: /[/\\]shared[/\\]projects[/\\]api.ts$/ }, () => ({
            contents:
              'export const projectsApi={detail:async()=>{globalThis.detailReads++;throw new Error(String(globalThis.detailFailure))}};',
            loader: 'js',
          }));
        },
      },
    ],
  });
  execFileSync(process.execPath, ['--input-type=module'], {
    cwd: frontendRoot,
    input: result.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  console.log('Saved forbidden/missing details fall back to home after a real lookup.');
});
