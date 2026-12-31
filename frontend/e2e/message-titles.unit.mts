import { test } from 'node:test';
import { build, frontendRoot } from './support/unitBuild.mts';
import { execFileSync } from 'node:child_process';
test('顶栏权限组合、消息标题与说明', async () => {
  const result = await build({
    stdin: {
      contents: `
      import { renderToStaticMarkup } from 'react-dom/server';
      import { RevenuePending, RevenueNotices } from './src/shared/revenue/RevenueSignals';
      import { ProjectInactivityNotices } from './src/shared/projects/ProjectInactivityNotices';
      import { MemoryRouter } from 'react-router-dom';
      import { TopbarMessageCenter } from './src/features/approvals/TopbarMessageCenter';
      import assert from 'node:assert/strict';
      import test from 'node:test';

      for (const approvals of [true, false]) {
        for (const notifications of [true, false]) {
          test('消息入口可见性 approvals=' + approvals + ' notifications=' + notifications, () => {
            const html = renderToStaticMarkup(
              <MemoryRouter>
                <TopbarMessageCenter actorId="viewer" canViewApprovals={approvals} canViewNotifications={notifications} />
              </MemoryRouter>,
            );
            if (!approvals && !notifications) assert.equal(html, '');
            else {assert.ok(html.includes('aria-label="消息与审批数量加载中"'));assert.ok(html.includes('消息与审批</span>'));assert.ok(html.includes('font-size:16px'));assert.ok(html.includes('data-testid="message-count"'))}
          });
        }
      }

      for (const [Component, title] of [
        [RevenuePending, '计收审核待办'],
        [RevenueNotices, '计收通知'],
        [ProjectInactivityNotices, '项目超时督办'],
      ]) {
        test(title, () => {
          const html = renderToStaticMarkup(<MemoryRouter><Component /></MemoryRouter>);
          assert.match(html, new RegExp('<h2[^>]*aria-label="' + title + '"'));
          assert.ok(html.includes('aria-label="' + title + '说明"'));
        });
      }
    `,
      loader: 'tsx',
      resolveDir: frontendRoot,
    },
    bundle: true,
    write: false,
    platform: 'node',
    jsx: 'automatic',
    loader: { '.css': 'empty', '.svg': 'dataurl' },
  });
  execFileSync(process.execPath, [], {
    cwd: frontendRoot,
    input: result.outputFiles[0].text,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
});
