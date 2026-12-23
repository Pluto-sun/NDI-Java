// TODO(API): 替换为数字化产品映射字典真实后端接口（/api/v1/admin/digital-product-mappings/*）

export type TargetPlatform = '格物工业互联网平台' | '工业大数据平台';

export const TARGET_PLATFORMS: TargetPlatform[] = ['格物工业互联网平台', '工业大数据平台'];

export interface DigitalProductMapping {
  id: string;
  productName: string;
  targetPlatform: TargetPlatform;
  enabled: boolean;
  remark: string;
  updatedBy: string;
  updatedAt: string;
}

const mappingStore: DigitalProductMapping[] = [
  {
    id: 'MAP-001',
    productName: '格物Unilink工业互联网平台',
    targetPlatform: '格物工业互联网平台',
    enabled: true,
    remark: '标准产品全称映射',
    updatedBy: '系统管理员',
    updatedAt: '2026-12-10 14:20',
  },
  {
    id: 'MAP-002',
    productName: '格物设备管理DMP',
    targetPlatform: '格物工业互联网平台',
    enabled: true,
    remark: '历史计收口径别名',
    updatedBy: '集团审核员',
    updatedAt: '2026-12-12 09:45',
  },
  {
    id: 'MAP-003',
    productName: '工业数据中台（标准版）',
    targetPlatform: '工业大数据平台',
    enabled: true,
    remark: '数科数据治理产品线归类',
    updatedBy: '系统管理员',
    updatedAt: '2026-12-15 16:30',
  },
  {
    id: 'MAP-004',
    productName: '联通工业数仓套件',
    targetPlatform: '工业大数据平台',
    enabled: false,
    remark: '旧版SKU已停用',
    updatedBy: '系统管理员',
    updatedAt: '2026-12-18 11:05',
  },
];

export const digitalMappingsMockApi = {
  // TODO(API): GET /api/v1/admin/digital-product-mappings
  async list(filter: {
    keyword?: string;
    platform?: string;
    enabled?: string;
  }): Promise<DigitalProductMapping[]> {
    return mappingStore.filter((m) => {
      if (filter.keyword) {
        const kw = filter.keyword.trim().toLowerCase();
        if (!`${m.productName} ${m.remark}`.toLowerCase().includes(kw)) return false;
      }
      if (filter.platform && m.targetPlatform !== filter.platform) return false;
      if (filter.enabled === 'true' && !m.enabled) return false;
      if (filter.enabled === 'false' && m.enabled) return false;
      return true;
    });
  },

  // TODO(API): POST / PUT /api/v1/admin/digital-product-mappings
  async save(payload: {
    id?: string;
    productName: string;
    targetPlatform: TargetPlatform;
    remark?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const trimmed = payload.productName.trim();
    const dup = mappingStore.find(
      (m) => m.productName.toLowerCase() === trimmed.toLowerCase() && m.id !== payload.id,
    );
    if (dup) {
      return { ok: false, error: `数字化产品「${trimmed}」已存在映射，请勿重复维护。` };
    }
    if (payload.id) {
      const target = mappingStore.find((m) => m.id === payload.id);
      if (target) {
        target.productName = trimmed;
        target.targetPlatform = payload.targetPlatform;
        target.remark = payload.remark?.trim() ?? '';
        target.updatedAt = '2026-12-23 16:35';
      }
    } else {
      mappingStore.unshift({
        id: `MAP-${Date.now()}`,
        productName: trimmed,
        targetPlatform: payload.targetPlatform,
        enabled: true,
        remark: payload.remark?.trim() ?? '',
        updatedBy: '系统管理员',
        updatedAt: '2026-12-23 16:35',
      });
    }
    return { ok: true };
  },

  // TODO(API): PATCH /api/v1/admin/digital-product-mappings/:id/toggle
  async toggle(id: string): Promise<void> {
    const target = mappingStore.find((m) => m.id === id);
    if (target) target.enabled = !target.enabled;
  },

  // TODO(API): DELETE /api/v1/admin/digital-product-mappings/:id
  async remove(id: string): Promise<void> {
    const idx = mappingStore.findIndex((m) => m.id === id);
    if (idx >= 0) mappingStore.splice(idx, 1);
  },
};
