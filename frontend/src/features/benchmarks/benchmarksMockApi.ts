// TODO(API): 替换为标杆项目分配真实后端接口（/api/v1/benchmarks/*）
const sampleProjects = [
  {
    id: 'sample-formal',
    unifiedName: '佛山智慧家电5G全连接工厂一期',
    refNo: 'CT-2026-0081',
    province: '广东省',
    customerName: '家电企业',
    benchmark: true,
  },
];
export const benchmarkProvinces = ['广东省', '山东省'];
const sampleOpportunities = [
  {
    id: 'sample',
    name: '淄博智能矿山无人驾驶调度',
    stage: '招投标',
    province: '山东省',
    customerName: '矿山企业',
    benchmark: true,
  },
];

export type BenchmarkEntityType = '正式项目' | '商机';

export interface BenchmarkRow {
  uid: string;
  entityType: BenchmarkEntityType;
  id: string;
  name: string;
  refOrStage: string;
  province: string;
  customerName: string;
  benchmark: boolean;
}

export interface BenchmarkAuditLog {
  id: string;
  time: string;
  actor: string;
  target: string;
  change: string;
  note: string;
}

const auditLogs: BenchmarkAuditLog[] = [
  {
    id: 'AUD-01',
    time: '2026-12-22 16:12',
    actor: '集团审核员',
    target: '佛山智慧家电5G全连接工厂一期（正式项目）',
    change: '否 → 是（标杆项目）',
    note: '入选2026集团标杆工厂名录',
  },
  {
    id: 'AUD-02',
    time: '2026-12-20 11:05',
    actor: '系统管理员',
    target: '淄博智能矿山无人驾驶调度（商机）',
    change: '否 → 是（标杆项目）',
    note: '矿山行业重点共创项目',
  },
];

export const benchmarksMockApi = {
  // TODO(API): GET /api/v1/benchmarks
  async list(filter: {
    entityType?: 'ALL' | BenchmarkEntityType;
    keyword?: string;
    province?: string;
    benchmark?: string;
  }): Promise<BenchmarkRow[]> {
    const combined: BenchmarkRow[] = [
      ...sampleProjects.map((p) => ({
        uid: `P:${p.id}`,
        entityType: '正式项目' as const,
        id: p.id,
        name: p.unifiedName,
        refOrStage: p.refNo,
        province: p.province,
        customerName: p.customerName,
        benchmark: p.benchmark,
      })),
      ...sampleOpportunities.map((o) => ({
        uid: `O:${o.id}`,
        entityType: '商机' as const,
        id: o.id,
        name: o.name,
        refOrStage: o.stage,
        province: o.province,
        customerName: o.customerName,
        benchmark: o.benchmark,
      })),
    ];

    return combined.filter((r) => {
      if (filter.entityType && filter.entityType !== 'ALL' && r.entityType !== filter.entityType) {
        return false;
      }
      if (filter.keyword) {
        const kw = filter.keyword.trim().toLowerCase();
        if (!`${r.name} ${r.refOrStage} ${r.customerName}`.toLowerCase().includes(kw)) {
          return false;
        }
      }
      if (filter.province && r.province !== filter.province) return false;
      if (filter.benchmark === 'true' && !r.benchmark) return false;
      if (filter.benchmark === 'false' && r.benchmark) return false;
      return true;
    });
  },

  // TODO(API): POST /api/v1/benchmarks/assign
  async batchAssign(uids: string[], value: boolean): Promise<void> {
    const projects = sampleProjects;
    const opps = sampleOpportunities;
    uids.forEach((uid) => {
      const [kind, id] = uid.split(':');
      if (kind === 'P') {
        const p = projects.find((x) => x.id === id);
        if (p) {
          p.benchmark = value;
          auditLogs.unshift({
            id: `AUD-${Date.now()}-${id}`,
            time: '2026-12-23 16:30',
            actor: '当前账号',
            target: `${p.unifiedName}（正式项目）`,
            change: value ? '否 → 是（标杆项目）' : '是 → 否（取消标杆）',
            note: '标杆项目分配页变更',
          });
        }
      } else {
        const o = opps.find((x) => x.id === id);
        if (o) {
          o.benchmark = value;
          auditLogs.unshift({
            id: `AUD-${Date.now()}-${id}`,
            time: '2026-12-23 16:30',
            actor: '当前账号',
            target: `${o.name}（商机）`,
            change: value ? '否 → 是（标杆项目）' : '是 → 否（取消标杆）',
            note: '标杆项目分配页变更',
          });
        }
      }
    });
  },

  // TODO(API): GET /api/v1/benchmarks/audit-logs
  async listAuditLogs(): Promise<BenchmarkAuditLog[]> {
    return [...auditLogs];
  },
};
