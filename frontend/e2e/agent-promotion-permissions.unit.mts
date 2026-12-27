import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

// Execute the real TypeScript modules without adding a test framework dependency.
function moduleUrl(path) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  return (
    'data:text/javascript;base64,' +
    Buffer.from(
      ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      }).outputText,
    ).toString('base64')
  );
}
const permissionsUrl = moduleUrl('../src/shared/auth/permissions.ts');
const source = readFileSync(
  new URL('../src/features/admin/agentPromotionPermissions.ts', import.meta.url),
  'utf8',
);
const compiled = ts
  .transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  .outputText.replace('../../shared/auth/permissions', permissionsUrl);
const { selectAgentPromotionPermissions } = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
);

test('shortcut adds exactly the four required permissions and preserves unrelated draft changes', () => {
  const current = new Set(['projects:view', 'approval.agent_review:approve']);
  const result = selectAgentPromotionPermissions(current);
  assert.deepEqual(
    [...result].sort(),
    [
      'projects:view',
      'approval.agent_review:approve',
      'capability.agents_development:view',
      'capability.agents_development:edit',
      'capability.agents_live:view',
      'capability.agents_live:create',
    ].sort(),
  );
  assert.deepEqual([...current], ['projects:view', 'approval.agent_review:approve']);
  assert.deepEqual(selectAgentPromotionPermissions(result), result);
});

test('partial selection is completed without granting delete, import, or live edit', () => {
  const current = new Set(['capability.agents_development:view', 'capability.agents_live:create']);
  assert.deepEqual(
    [...selectAgentPromotionPermissions(current)].sort(),
    [
      'capability.agents_development:view',
      'capability.agents_development:edit',
      'capability.agents_live:view',
      'capability.agents_live:create',
    ].sort(),
  );
});
