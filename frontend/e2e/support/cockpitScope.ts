import { MAINLAND_PROVINCES } from '../../src/shared/cockpit/provinces';

export const boards = {
  workbench: ['/workbench', 'project-dashboard', '/projects/workbench/dashboard'],
  scheduling: [
    '/workbench/scheduling?year=2026',
    'scheduling-board',
    '/production/plans/scheduling-overview',
  ],
  wangwu: ['/workbench/wangwu', 'wangwu-board', '/capability/wangwu-cockpit'],
  revenue: ['/workbench/revenue', 'revenue-board', '/revenue/cockpit/annual-overview'],
} as const;
export type Kind = keyof typeof boards;
export const gd = '广东省',
  hn = '海南省';
const date = '2026-06-01T03:00:00Z';
const codes =
  '11 12 13 14 15 21 22 23 31 32 33 34 35 36 37 41 42 43 44 45 46 50 51 52 53 54 61 62 63 64 65'.split(
    ' ',
  );
const regions = MAINLAND_PROVINCES.map((name, i) => ({
  name,
  adcode: codes[i] + '0000',
  key: codes[i] + '0000',
}));
const zero = { count: 0, amount: 0 };

export function fixture(
  kind: Kind,
  province: string | null,
  authorizedProvinces: readonly string[],
  activities: boolean,
) {
  const count = province === gd ? 27 : province === hn ? 64 : 91;
  const rows = regions.filter((r) => !province || r.name === province);
  const scope = authorizedProvinces.length === 1 ? 'CITY' : 'NATIONAL';
  if (kind === 'workbench') {
    if (activities)
      return [
        {
          id: 'a',
          projectId: 'p',
          projectName: (province || '全国') + '变动',
          province: province || gd,
          industry: '工业',
          products: 'GEWU',
          leaderName: '负责人',
          eventType: 'PROJECT_CREATED',
          occurredAt: date,
          beforeStage: null,
          afterStage: 'BIDDING',
          beforeAmount: null,
          afterAmount: count,
        },
      ];
    const current = {
      projectCount: count,
      totalAmount: count,
      provinceCount: province ? 1 : 2,
      network: zero,
      digital: { count, amount: count },
      intelligent: zero,
      gewu: { count, amount: count },
      bigData: zero,
      wangwu: zero,
    };
    return {
      authorizedProvinces,
      current,
      stages: [],
      trend: [],
      provinces: rows.map((r) => ({ ...r, id: r.key, cities: [], summary: current })),
    };
  }
  if (kind === 'wangwu')
    return {
      authorizedProvinces,
      scope,
      year: 2026,
      currentMonth: 6,
      availableYears: [2026],
      deployments: 3,
      deployedProvinces: 2,
      generatedAt: date,
      agents: count,
      components: 0,
      tokenAmount: '0',
      customers: 0,
      provinces: 0,
      statuses: [],
      stages: [],
      regions: [],
      customerTokens: [],
      customerRanking: [],
      quality: {
        missingStatus: 0,
        missingStage: 0,
        missingCustomer: 0,
        pending: 0,
        agentsWithoutTokens: count,
      },
    };
  if (kind === 'scheduling') {
    const total = { planned: String(count), recognized: '0', gap: String(count), rate: '0' };
    return {
      authorizedProvinces,
      total,
      productionScope: scope,
      revenueScope: 'NATIONAL',
      plannedProjects: count,
      recognizedProjects: 0,
      empty: false,
      categories: [{ name: '数字化', amounts: total }],
      months: [],
      provinces: rows.map((r) => ({ ...r, province: true, total, months: [] })),
    };
  }
  const nationalProvinces = rows.map((r) => {
    const [net5g, gewu, bigData, wangwu, total] =
      r.name === gd
        ? ['2', '1234.565', '4', '5', '1247']
        : r.name === hn
          ? ['10', '1', '11', '1', '23']
          : ['0', '0', '0', '0', '0'];
    return {
      ...r,
      products: { net5g, gewu, bigData, wangwu },
      geographic: true,
      organization: false,
      hasRevenue: total !== '0',
      months: [],
      gewu: null,
      total: {
        network: net5g,
        digital: r.name === gd ? '1238.565' : r.name === hn ? '12' : '0',
        intelligent: wangwu,
        total,
      },
    };
  });
  const money = {
    network: '0',
    digital: '0',
    intelligent: '0',
    total: province ? nationalProvinces[0].total.total : '1270',
  };
  return {
    authorizedProvinces,
    year: 2026,
    currentMonth: 6,
    availableYears: [2026],
    nationalRevenue: !province,
    projectScope: scope,
    coveredProvinces: province ? 1 : 2,
    total: money,
    conflicts: [],
    months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, occurred: i === 0, money })),
    regions: nationalProvinces.filter((r) => r.hasRevenue),
    nationalProvinces,
  };
}
