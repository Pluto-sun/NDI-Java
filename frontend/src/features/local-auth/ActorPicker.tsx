import { BrandLogo } from '../../shared/ui/BrandLogo';
import { Select, Button, Card } from 'antd';
import { useState } from 'react';
import type { ProjectUser } from '../../shared/types';
import { Feedback } from '../../shared/ui/Feedback';

export function ActorPicker({
  actors,
  error,
  onSelect,
  onRetry,
}: {
  actors: ProjectUser[];
  error: string;
  onSelect: (id: string) => Promise<void>;
  onRetry: () => void;
}) {
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <main
      data-testid="actor-picker"
      className="ndi-antd-scope"
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: 'minmax(0,1.2fr) minmax(420px,1fr)',
        background: 'white',
      }}
    >
      <div
        style={{
          padding: '10vh 7vw',
          background: 'linear-gradient(145deg,#fff 20%, #fff0f0)',
          borderTop: '6px solid #D61F26',
        }}
      >
        <BrandLogo login />
        <h1
          style={{
            fontSize: 'clamp(36px,4vw,60px)',
            marginTop: '14vh',
            lineHeight: 1.3,
            color: '#D61F26',
          }}
        >
          项目管理
          <br />
          从清晰的业务流程开始
        </h1>
        <p>项目管理、计收管理、排产管理与能力指标分模块协作，经营分析与业务办理统一呈现。</p>
      </div>
      <section
        style={{ display: 'grid', placeItems: 'center', padding: 32 }}
        aria-labelledby="entry-title"
      >
        <Card style={{ width: '100%', maxWidth: 410 }}>
          <span className="eyebrow">ACCOUNT ACCESS</span>
          <h2 id="entry-title">选择账号</h2>
          <p>选择账号进入平台，菜单和数据范围由账号角色决定。</p>
          {error && <Feedback tone="error">{error}</Feedback>}
          {actors.length === 0 ? (
            <>
              <Feedback>
                当前数据库没有已启用账号。请运行本地演示数据脚本，或导入已有测试账号。
              </Feedback>
              <Button onClick={onRetry}>重新检查连接</Button>
            </>
          ) : (
            <>
              <label htmlFor="actor">账号</label>
              <Select
                id="actor"
                aria-label="账号"
                style={{ width: '100%', marginTop: 8 }}
                size="large"
                showSearch={{ optionFilterProp: 'label' }}
                virtual={false}
                disabled={busy}
                value={selected || undefined}
                placeholder="请选择账号"
                onChange={setSelected}
                options={actors.map((actor) => ({
                  value: actor.id,
                  label: `${actor.displayName} · ${actor.roleCodes.join('、')}`,
                }))}
                optionRender={(option) => (
                  <span data-testid={`actor-${option.value}`}>{option.label}</span>
                )}
              />
              <Button
                type="primary"
                block
                size="large"
                style={{ marginTop: 20 }}
                disabled={!selected || busy}
                onClick={async () => {
                  setBusy(true);
                  await onSelect(selected);
                  setBusy(false);
                }}
              >
                {busy ? '正在进入…' : '进入项目管理'}
              </Button>
            </>
          )}
        </Card>
      </section>
    </main>
  );
}
