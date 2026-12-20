import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { App, ConfigProvider, Dropdown, Empty, Select, theme, type SelectProps } from 'antd';
import {
  AppstoreOutlined,
  DownOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  LeftOutlined,
} from '@ant-design/icons';
import { DarkMode } from './Cockpit';
import { usePermissions } from '../auth/PermissionContext';
import './cockpitDark.css';

export const COCKPIT_PALETTE = {
  cyan: '#00E5FF',
  blue: '#38BDF8',
  indigo: '#6366F1',
  purple: '#A78BFA',
  emerald: '#2DD4BF',
  amber: '#F59E0B',
  red: '#E60012',
  text: '#F1F7FF',
  textSecondary: '#CBD5E1',
  gridLine: 'rgba(56, 189, 248, 0.15)',
  axisLine: 'rgba(56, 189, 248, 0.32)',
} as const;

export const DARK_TOOLTIP_STYLE = {
  backgroundColor: 'rgba(6, 20, 48, 0.95)',
  borderColor: 'rgba(0, 229, 255, 0.5)',
  borderWidth: 1,
  textStyle: { color: '#F1F7FF', fontSize: 13 },
} as const;

export const DARK_AXIS_COMMON = {
  axisLine: { lineStyle: { color: COCKPIT_PALETTE.axisLine } },
  axisTick: { show: false },
  axisLabel: { color: COCKPIT_PALETTE.textSecondary, fontSize: 12 },
  splitLine: { lineStyle: { color: COCKPIT_PALETTE.gridLine, type: 'dashed' as const } },
} as const;

const WORKBENCH_FALLBACK_ROUTES = [
  { key: 'projects:view', path: '/projects' },
  { key: 'revenue:view', path: '/revenue' },
  { key: 'production:view', path: '/scheduling' },
  { key: 'capability.gewu:view', path: '/capability/gewu' },
  { key: 'capability.agents_live:view', path: '/capability/agents-live' },
  { key: 'approvals:view', path: '/approvals' },
] as const;

const COCKPIT_SWITCH_ITEMS = [
  { key: '/workbench', label: '项目管理驾驶舱', perm: 'cockpit.projects:view' },
  { key: '/workbench/revenue', label: '工业三化计收驾驶舱', perm: 'cockpit.revenue:view' },
  { key: '/workbench/scheduling', label: '工业三化排产驾驶舱', perm: 'cockpit.scheduling:view' },
  { key: '/workbench/wangwu', label: '万悟能力指标驾驶舱', perm: 'cockpit.wangwu:view' },
] as const;

export type KpiTone = 'cyan' | 'blue' | 'emerald' | 'purple' | 'amber' | 'red';

const TONE_COLORS: Record<KpiTone, { stroke: string; fill: string; text: string; value: string }> =
  {
    cyan: { stroke: '#00E5FF', fill: 'rgba(0, 229, 255, 0.16)', text: '#00E5FF', value: '#00E5FF' },
    blue: {
      stroke: '#38BDF8',
      fill: 'rgba(56, 189, 248, 0.16)',
      text: '#38BDF8',
      value: '#F0F9FF',
    },
    emerald: {
      stroke: '#2DD4BF',
      fill: 'rgba(45, 212, 191, 0.16)',
      text: '#2DD4BF',
      value: '#5EEAD4',
    },
    purple: {
      stroke: '#A78BFA',
      fill: 'rgba(167, 139, 250, 0.16)',
      text: '#A78BFA',
      value: '#DDD6FE',
    },
    amber: {
      stroke: '#F59E0B',
      fill: 'rgba(245, 158, 11, 0.16)',
      text: '#FBBF24',
      value: '#FCD34D',
    },
    red: { stroke: '#E60012', fill: 'rgba(230, 0, 18, 0.18)', text: '#FF4D5A', value: '#FF7882' },
  };

function BrandHexLogo() {
  return (
    <svg width="28" height="28" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="ndi-brand-grad" x1="0" y1="0" x2="36" y2="36">
          <stop offset="0%" stopColor="#00E5FF" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <polygon
        points="18,2 32,10 32,26 18,34 4,26 4,10"
        fill="rgba(0,229,255,0.14)"
        stroke="url(#ndi-brand-grad)"
        strokeWidth="2"
      />
      <polygon
        points="18,8 26,13 26,23 18,28 10,23 10,13"
        fill="rgba(56,189,248,0.22)"
        stroke="#00E5FF"
        strokeWidth="1.2"
      />
      <circle cx="18" cy="18" r="3" fill="#00E5FF" />
    </svg>
  );
}

function HeaderDecorationSvg() {
  return (
    <svg
      className="ndi-ck-header-bg-svg"
      viewBox="0 0 1920 58"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ndi-hdr-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.1" />
          <stop offset="28%" stopColor="#38BDF8" stopOpacity="0.7" />
          <stop offset="50%" stopColor="#00E5FF" stopOpacity="1" />
          <stop offset="72%" stopColor="#38BDF8" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#00E5FF" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="ndi-hdr-trap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0B2A5E" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#071B3E" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <polygon
        points="680,0 1240,0 1200,52 720,52"
        fill="url(#ndi-hdr-trap)"
        stroke="rgba(0,229,255,0.52)"
        strokeWidth="1.2"
      />
      <polyline
        points="0,54 696,54 720,52"
        fill="none"
        stroke="url(#ndi-hdr-line)"
        strokeWidth="1.4"
      />
      <polyline
        points="1200,52 1224,54 1920,54"
        fill="none"
        stroke="url(#ndi-hdr-line)"
        strokeWidth="1.4"
      />
      <line x1="760" y1="53" x2="1160" y2="53" stroke="#00E5FF" strokeWidth="2.2" opacity="0.9" />
      <g stroke="#38BDF8" strokeWidth="2" opacity="0.55">
        <line x1="654" y1="14" x2="672" y2="42" />
        <line x1="640" y1="18" x2="656" y2="42" opacity="0.7" />
        <line x1="626" y1="22" x2="640" y2="42" opacity="0.45" />
        <line x1="1266" y1="14" x2="1248" y2="42" />
        <line x1="1280" y1="18" x2="1264" y2="42" opacity="0.7" />
        <line x1="1294" y1="22" x2="1280" y2="42" opacity="0.45" />
      </g>
    </svg>
  );
}

export function CockpitScreen({
  id,
  title,
  subtitle,
  controls,
  footer,
  children,
}: {
  id: string;
  title: string;
  subtitle: string;
  controls?: ReactNode;
  footer?: ReactNode;
  singleScreen?: boolean;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission } = usePermissions();
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const backTarget =
    WORKBENCH_FALLBACK_ROUTES.find((r) => hasPermission(r.key))?.path ?? '/projects';

  const switchMenuItems = COCKPIT_SWITCH_ITEMS.filter((item) => hasPermission(item.perm)).map(
    (item) => ({
      key: item.key,
      label: item.label,
      disabled: location.pathname.replace(/\/$/, '') === item.key,
    }),
  );

  function toggleFullscreen() {
    void (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(() => {});
  }

  return (
    <DarkMode.Provider value={true}>
      <ConfigProvider
        theme={{
          algorithm: theme.darkAlgorithm,
          token: {
            colorPrimary: '#00B8D9',
            colorBgLayout: '#050D1F',
            colorBgContainer: '#091A3A',
            colorBgElevated: '#0C224A',
            colorBorder: 'rgba(56, 189, 248, 0.28)',
            colorBorderSecondary: 'rgba(56, 189, 248, 0.16)',
            colorText: '#F1F7FF',
            colorTextSecondary: '#CBD5E1',
            borderRadius: 5,
          },
        }}
      >
        <App className="ndi-antd-scope">
          <div className="ndi-ck-viewport">
            <main
              data-testid={id}
              data-theme="dark"
              aria-label={title}
              className={`ndi-cockpit-dark${isFullscreen ? ' is-fullscreen' : ''}`}
            >
              <header className="ndi-ck-header">
                <HeaderDecorationSvg />
                <div className="ndi-ck-header-left">
                  <div className="ndi-ck-brand">
                    <BrandHexLogo />
                    <span className="ndi-ck-brand-title">工业三化运营平台</span>
                  </div>
                  <Link to={backTarget} className="ndi-ck-back-btn">
                    <LeftOutlined aria-hidden="true" style={{ fontSize: 11 }} />
                    返回工作台
                  </Link>
                </div>

                <div className="ndi-ck-header-center">
                  <h1 className="ndi-ck-main-title">{title}</h1>
                  <span className="ndi-ck-sub-title">{subtitle}</span>
                </div>

                <div className="ndi-ck-header-right">
                  {controls}
                  {switchMenuItems.length > 1 && (
                    <Dropdown
                      trigger={['click']}
                      classNames={{ root: 'ndi-ck-dropdown-popup' }}
                      menu={{
                        items: switchMenuItems,
                        onClick: ({ key }) => navigate(key),
                      }}
                    >
                      <button type="button" className="ndi-ck-icon-btn" title="切换驾驶舱大屏">
                        <AppstoreOutlined aria-hidden="true" />
                        <span>切换大屏</span>
                        <DownOutlined aria-hidden="true" style={{ fontSize: 10 }} />
                      </button>
                    </Dropdown>
                  )}
                  <button
                    type="button"
                    className="ndi-ck-icon-btn"
                    onClick={toggleFullscreen}
                    title={isFullscreen ? '退出全屏' : '全屏演示'}
                    aria-label={isFullscreen ? '退出全屏' : '全屏'}
                  >
                    {isFullscreen ? (
                      <FullscreenExitOutlined aria-hidden="true" />
                    ) : (
                      <FullscreenOutlined aria-hidden="true" />
                    )}
                  </button>
                </div>
              </header>

              <div className="ndi-ck-body" data-testid="cockpit">
                {children}
                {footer && <footer className="ndi-ck-footer">{footer}</footer>}
              </div>
            </main>
          </div>
        </App>
      </ConfigProvider>
    </DarkMode.Provider>
  );
}

export function CockpitSelect<ValueType = string>({
  className = '',
  popupMatchSelectWidth = false,
  size = 'small',
  ...props
}: SelectProps<ValueType>) {
  return (
    <Select<ValueType>
      size={size}
      popupMatchSelectWidth={popupMatchSelectWidth}
      className={`ndi-ck-select ${className}`.trim()}
      classNames={{ popup: { root: 'ndi-ck-select-popup' } }}
      {...props}
    />
  );
}

export function TechPanel({
  id,
  title,
  icon,
  note,
  extra,
  noPad = false,
  className = '',
  style,
  testId,
  children,
}: {
  id?: string;
  title: string;
  icon?: ReactNode;
  note?: string;
  extra?: ReactNode;
  noPad?: boolean;
  className?: string;
  style?: CSSProperties;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-label={title}
      data-testid={testId}
      className={`ndi-ck-panel ${className}`.trim()}
      style={style}
    >
      <span className="ndi-ck-corner tl" aria-hidden="true" />
      <span className="ndi-ck-corner tr" aria-hidden="true" />
      <span className="ndi-ck-corner bl" aria-hidden="true" />
      <span className="ndi-ck-corner br" aria-hidden="true" />
      <div className="ndi-ck-panel-head">
        <div className="ndi-ck-panel-title-wrap">
          <span className="ndi-ck-panel-accent" aria-hidden="true" />
          {icon && (
            <span className="ndi-ck-panel-icon" aria-hidden="true">
              {icon}
            </span>
          )}
          <h2 className="ndi-ck-panel-title">{title}</h2>
          <span className="ndi-ck-panel-slashes" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </div>
        {(note || extra) && (
          <div className="ndi-ck-panel-extra">
            {extra}
            {note && <span className="ndi-ck-panel-note">{note}</span>}
          </div>
        )}
      </div>
      <div className={`ndi-ck-panel-body${noPad ? ' no-pad' : ''}`}>{children}</div>
    </section>
  );
}

export interface KpiItem {
  key?: string;
  label: string;
  badge?: string;
  value: string | number;
  unit?: string;
  secondaryValue?: string | number;
  secondaryUnit?: string;
  subText?: string;
  hint?: string;
  tone?: KpiTone;
  icon?: ReactNode;
}

export function KpiGrid({
  items,
  ariaLabel = '当前经营指标',
  compact = false,
}: {
  items: KpiItem[];
  ariaLabel?: string;
  compact?: boolean;
}) {
  const cols = items.length || 4;
  return (
    <section
      aria-label={ariaLabel}
      className={`ndi-ck-kpi-grid${compact || cols >= 6 ? ' is-compact' : ''}`}
      style={{ '--kpi-cols': cols } as CSSProperties}
    >
      {items.map((item, idx) => {
        const tone = TONE_COLORS[item.tone ?? (idx === 0 ? 'cyan' : 'blue')];
        const isDual = item.secondaryValue !== undefined;
        return (
          <div
            key={item.key ?? item.label}
            className="ndi-ck-kpi-card"
            data-testid="dashboard-kpi"
            title={item.hint}
          >
            <div className="ndi-ck-kpi-icon-hex" style={{ color: tone.text }}>
              <svg className="ndi-ck-hex-bg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <polygon
                  points="24,2 43,13 43,35 24,46 5,35 5,13"
                  fill={tone.fill}
                  stroke={tone.stroke}
                  strokeWidth="1.5"
                />
                <polygon
                  points="24,7 38,15 38,33 24,41 10,33 10,15"
                  fill="none"
                  stroke={tone.stroke}
                  strokeWidth="0.8"
                  opacity="0.45"
                />
              </svg>
              <span className="ndi-ck-kpi-glyph" aria-hidden="true">
                {item.icon}
              </span>
            </div>
            <div className="ndi-ck-kpi-content">
              <div className="ndi-ck-kpi-top-row">
                <div className="ndi-ck-kpi-label">{item.label}</div>
                {item.badge && (
                  <span
                    className="ndi-ck-kpi-badge ndi-ck-num"
                    style={{ borderColor: `${tone.stroke}66`, color: tone.value }}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <div className={`ndi-ck-kpi-values ndi-ck-num${isDual ? ' is-dual' : ''}`}>
                <strong
                  className="ndi-ck-kpi-main"
                  data-testid="reading"
                  style={{ color: tone.value }}
                >
                  {item.value}
                  {item.unit && <span className="ndi-ck-kpi-unit">{item.unit}</span>}
                </strong>
                {isDual && (
                  <>
                    <span className="ndi-ck-kpi-sep">/</span>
                    <strong className="ndi-ck-kpi-main" data-testid="reading">
                      {item.secondaryValue}
                      {item.secondaryUnit && (
                        <span className="ndi-ck-kpi-unit">{item.secondaryUnit}</span>
                      )}
                    </strong>
                  </>
                )}
              </div>
              {item.subText && <div className="ndi-ck-kpi-sub ndi-ck-num">{item.subText}</div>}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export interface RankBarItem {
  id: string;
  name: string;
  value: number;
  displayValue: string;
  subText?: string;
  hint?: string;
}

export function RankBarList({
  items,
  emptyText = '暂无排行数据',
  onSelect,
  compact = false,
}: {
  items: RankBarItem[];
  emptyText?: string;
  onSelect?: (id: string) => void;
  compact?: boolean;
}) {
  if (!items.length) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />;
  }
  const max = Math.max(1e-6, ...items.map((item) => Math.abs(item.value)));
  return (
    <div
      className={`ndi-ck-rank-list${compact ? ' is-compact' : ''}`}
      data-testid="dashboard-ranking"
    >
      {items.map((item, idx) => {
        const rank = idx + 1;
        const rankClass = rank <= 3 ? `rank-${rank}` : 'rank-other';
        const pct = Math.max(3, Math.min(100, (Math.abs(item.value) / max) * 100));
        return (
          <div
            key={item.id}
            className={`ndi-ck-rank-item ${rankClass}${onSelect ? ' is-clickable' : ''}`}
            title={item.hint ?? `${item.name}：${item.displayValue}`}
            role={onSelect ? 'button' : undefined}
            tabIndex={onSelect ? 0 : undefined}
            onClick={onSelect ? () => onSelect(item.id) : undefined}
            onKeyDown={
              onSelect
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(item.id);
                    }
                  }
                : undefined
            }
          >
            <span className={`ndi-ck-medal ndi-ck-num ${rankClass}`}>{rank}</span>
            <div className="ndi-ck-rank-main">
              <div className="ndi-ck-rank-top">
                <span className="ndi-ck-rank-name">{item.name}</span>
                <span className="ndi-ck-rank-val ndi-ck-num">
                  {item.displayValue}
                  {item.subText && <span className="ndi-ck-rank-sub">{item.subText}</span>}
                </span>
              </div>
              <div className="ndi-ck-bar-track">
                <div
                  className={`ndi-ck-bar-fill${item.value < 0 ? ' is-negative' : ''}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
