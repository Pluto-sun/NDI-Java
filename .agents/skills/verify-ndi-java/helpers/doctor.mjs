#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
export default async function doctor() {
  const containers = execFileSync('docker', ['compose', '-f', root + 'docker/compose.e2e.yml', 'ps', '--format', 'json'], { encoding: 'utf8' });
  if (!containers.includes('mysql') || !containers.includes('minio')) throw new Error('隔离验收容器缺失');
  for (const url of ['http://127.0.0.1:18080/actuator/health', 'http://127.0.0.1:18081/health', 'http://127.0.0.1:15173']) {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`未就绪: ${url} ${response.status}`);
  }
  const mode = process.env.NDI_E2E_AUTH_MODE || 'LOCAL_ACTOR';
  const me = await fetch('http://127.0.0.1:18080/api/v1/auth/me', {
    headers: mode === 'SESSION' ? {} : { 'X-NDI-Actor-Id': '44444444-4444-4444-8444-444444444444' },
    signal: AbortSignal.timeout(5000),
  });
  if (me.status !== (mode === 'SESSION' ? 401 : 200)) throw new Error(`认证模式不符: ${mode} ${me.status}`);
  const jar = readFileSync(root + 'target/ndi-0.1.0-SNAPSHOT.jar');
  console.log(JSON.stringify({ doctor: 'PASS', mode, commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), jarSha256: createHash('sha256').update(jar).digest('hex') }));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await doctor();
