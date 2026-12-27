import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('PNG 导出主题、三倍密度和失败释放', async () => {
  const result = await build({
    stdin: {
      contents: `
    import assert from 'node:assert/strict';
    import {chartPng} from './src/shared/cockpit/chartExport';
    const screen={getWidth:()=>640,getHeight:()=>360,getOption:()=>({series:[{type:'bar',data:[3]}]})};
    for(const dark of [true,false]) {
      let disposed=0;
      const create=(w,h)=>{
        assert.equal(w,640); assert.equal(h,360);
        return {setOption(option){assert.equal(option.animation,false);assert.deepEqual(option.series[0].data,[3]);},getDataURL(options){assert.deepEqual(options,{type:'png',pixelRatio:3,backgroundColor:dark?'#091A3A':'#FFFFFF'});return 'data:image/png;base64,real';},dispose(){disposed++}};
      };
      assert.equal(chartPng(screen,dark,create),'data:image/png;base64,real');
      assert.equal(disposed,1);
    }
    let disposed=0;
    assert.throws(()=>chartPng(screen,true,()=>({setOption(){throw Error('render failed');},dispose(){disposed++;}})),/render failed/);
    assert.equal(disposed,1);
  `,
      resolveDir: frontendRoot,
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
  });
  execFileSync(process.execPath, [], {
    cwd: frontendRoot,
    input: result.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  console.log('PNG export format, 3x density, theme background and cleanup passed.');
});
