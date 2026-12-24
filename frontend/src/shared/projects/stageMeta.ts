export const PROJECT_STAGE_TAG_COLORS: Record<string, string> = {
  SOLUTION_EXCHANGE: 'blue',
  SOLUTION: 'blue',
  BIDDING: 'geekblue',
  CONVERTED: 'green',
  LEGACY_SIGNED: 'purple',
  SIGNED: 'purple',
  COLLECTION: 'green',
  TERMINATED: 'default',
};
export const STAGE_LABELS: Record<string, string> = {
  SOLUTION_EXCHANGE: '方案交流',
  SOLUTION: '方案交流',
  BIDDING: '招投标',
  CONVERTED: '已转签约',
  LEGACY_SIGNED: '已签约（旧）',
  SIGNED: '签约',
  COLLECTION: '待计收',
  TERMINATED: '已终止',
};
export function projectStageLabel(
  code: string | null,
  stages: readonly { code: string; label: string }[] = [],
): string {
  return (
    stages.find((stage) => stage.code === code)?.label ??
    (code ? (STAGE_LABELS[code] ?? code) : '-')
  );
}
export const STAGE_CHART_COLORS: Record<string, string> = {
  SOLUTION_EXCHANGE: '#38BDF8',
  BIDDING: '#818CF8',
  CONVERTED: '#2DD4BF',
  LEGACY_SIGNED: '#F59E0B',
  SIGNED: '#2DD4BF',
  COLLECTION: '#F59E0B',
  TERMINATED: '#E60012',
};
export const STAGE_ACTIVITY_COLORS: Record<string, string> = {
  SOLUTION_EXCHANGE: '#38BDF8',
  BIDDING: '#818CF8',
  CONVERTED: '#2DD4BF',
  LEGACY_SIGNED: '#F59E0B',
  SIGNED: '#2DD4BF',
  COLLECTION: '#F59E0B',
  TERMINATED: '#FF4D5A',
};

export const PROJECT_STAGE_TABS = [
  { code: '', label: '全部' },
  ...['SOLUTION_EXCHANGE', 'BIDDING', 'CONVERTED', 'LEGACY_SIGNED'].map((code) => ({
    code,
    label: STAGE_LABELS[code],
  })),
];

export const OPPORTUNITY_COCKPIT_TABS = [
  ...PROJECT_STAGE_TABS,
  { code: 'TERMINATED', label: STAGE_LABELS.TERMINATED },
];
