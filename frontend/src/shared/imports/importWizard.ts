import type { ImportFieldGroup, ImportWizardConfig } from './context';
import type { ImportBatch, ImportConfiguration, ImportNameReview, ImportTask } from './types';

export function sourceCells(value: string | null): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(value ?? '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? Object.fromEntries(
          Object.entries(parsed).filter(
            ([key, value]) => !key.startsWith('__') && typeof value === 'string',
          ),
        )
      : {};
  } catch {
    return {};
  }
}
export function editImportCells(json: string | null, config: ImportWizardConfig) {
  const values = sourceCells(json);
  const { province } = config;
  if (!province) return values;
  for (const field of [province.field, province.secondaryField]) {
    if (!field) continue;
    const value = values[field];
    if (!value?.trim()) continue;
    const options = config.fieldOptions?.(field, values) ?? [];
    if (options.includes(value)) continue;
    const alias = provinceAlias(value);
    if (!alias) continue;
    const matches = province.names.filter(
      (name) => options.includes(name) && provinceAlias(name) === alias,
    );
    if (matches.length === 1) values[field] = matches[0];
  }
  return values;
}

export function changeImportCell(
  config: ImportWizardConfig,
  cells: Record<string, string>,
  field: string,
  value: string,
) {
  if (config.changeRowField) return config.changeRowField(cells, field, value);
  const next = { ...cells, [field]: value };
  const { province } = config;
  if (province?.cityField && field === province.field && value !== cells[field]) {
    next[province.cityField] = '';
  }
  return next;
}

export function importRowChanges(row: ImportRow, cells: Record<string, string>) {
  const before = sourceCells(row.sourceCellsJson);
  return Object.fromEntries(Object.entries(cells).filter(([key, value]) => value !== before[key]));
}

function provinceAlias(name: string) {
  return name.trim().replace(/(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/, '');
}

export function rowErrors(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : ['行错误信息无法解析'];
  } catch {
    return ['行错误信息无法解析'];
  }
}

const MULTILINE_KEYWORDS = [
  '内容',
  '进展',
  '简述',
  '备注',
  '说明',
  '简介',
  'TDL',
  '组件',
  '需求',
  '下一步动作',
];

const SUMMARY_ERROR_KEYWORDS = [
  '重复',
  '已存在',
  '同名',
  '之和',
  '合计',
  '超过项目总金额',
  '超总金额',
  '至少填写一项',
  '整月',
  '已有真实快照',
  '未匹配到',
  '无法匹配',
  '行错误信息无法解析',
];

const COMPOSITE_LOCATION_KEYWORDS = [
  '省份和地市',
  '省分和地市',
  '所属省分/所属地市',
  '所属省分和所属地市',
  '省市',
  '不属于该省',
  '不在该省',
  '与省分不匹配',
  '与省份不匹配',
  '地市不属于',
];

export function isMultilineImportField(field: string, config: ImportWizardConfig): boolean {
  return (
    Boolean(config.multilineFields?.includes(field)) ||
    MULTILINE_KEYWORDS.some((keyword) => field.includes(keyword))
  );
}

export function buildImportFieldGroups(
  fields: string[],
  groups?: ImportFieldGroup[],
): { title: string; fields: string[] }[] {
  if (!groups?.length) return [{ title: '字段信息', fields }];
  const available = new Set(fields);
  const assigned = new Set<string>();
  const result: { title: string; fields: string[] }[] = [];

  for (const group of groups) {
    const picked: string[] = [];
    for (const field of group.fields ?? []) {
      if (available.has(field) && !assigned.has(field)) {
        assigned.add(field);
        picked.push(field);
      }
    }
    if (group.match) {
      for (const field of fields) {
        if (!assigned.has(field) && group.match(field)) {
          assigned.add(field);
          picked.push(field);
        }
      }
    }
    if (picked.length) result.push({ title: group.title, fields: picked });
  }

  const rest = fields.filter((field) => !assigned.has(field));
  if (rest.length) result.push({ title: '其他字段', fields: rest });
  return result.length ? result : [{ title: '字段信息', fields }];
}

export function classifyRowErrors(
  errors: string[],
  fields: string[],
  config: ImportWizardConfig,
): { fieldErrors: Record<string, string[]>; summaryErrors: string[] } {
  const fieldErrors: Record<string, string[]> = {};
  const summaryErrors: string[] = [];
  const fieldSet = new Set(fields);

  const pushFieldError = (field: string, message: string) => {
    const list = (fieldErrors[field] ??= []);
    if (!list.includes(message)) list.push(message);
  };

  const tokens: { field: string; token: string }[] = [];
  for (const field of fields) {
    const label = config.fieldLabel?.(field) ?? field;
    const candidates = new Set([
      field,
      label,
      field.replace(/（[^）]*）$/u, '').trim(),
      label.replace(/（[^）]*）$/u, '').trim(),
    ]);
    for (const token of candidates) {
      if (token.length >= 2) tokens.push({ field, token });
    }
  }
  tokens.sort((a, b) => b.token.length - a.token.length);

  for (const raw of errors) {
    const message = raw.trim();
    if (!message) continue;

    if (SUMMARY_ERROR_KEYWORDS.some((keyword) => message.includes(keyword))) {
      summaryErrors.push(message);
      continue;
    }

    const secondary = config.province?.secondaryField;
    const isCompositeLocation =
      COMPOSITE_LOCATION_KEYWORDS.some((keyword) => message.includes(keyword)) &&
      (!secondary || !message.includes(secondary));

    if (isCompositeLocation && config.province) {
      const pField = config.province.field;
      const cField = config.province.cityField;
      let matchedAny = false;
      if (pField && fieldSet.has(pField)) {
        pushFieldError(pField, message);
        matchedAny = true;
      }
      if (cField && fieldSet.has(cField)) {
        pushFieldError(cField, message);
        matchedAny = true;
      }
      if (!matchedAny) summaryErrors.push(message);
      continue;
    }

    const matchedFields = new Set<string>();
    let remaining = message;
    for (const { field, token } of tokens) {
      if (remaining.includes(token)) {
        matchedFields.add(field);
        remaining = remaining.replaceAll(token, ' ');
      }
    }

    if (
      !matchedFields.size &&
      config.province &&
      fieldSet.has(config.province.field) &&
      (message.includes('无权导入') || message.includes('权限范围')) &&
      message.includes('省')
    ) {
      matchedFields.add(config.province.field);
    }

    if (matchedFields.size) {
      for (const field of matchedFields) pushFieldError(field, message);
    } else {
      summaryErrors.push(message);
    }
  }

  return { fieldErrors, summaryErrors };
}
export function nameAccepted(review: ImportNameReview | null) {
  return (
    !review ||
    review.level === 'NONE' ||
    (review.confirmed && (review.level !== 'STRONG' || (review.reason?.trim().length ?? 0) >= 5))
  );
}
export const canImportRow = (row: ImportRow) =>
  row.status === 'READY' && nameAccepted(row.nameReview);

export function selectedFor(task: ImportTask) {
  const saved = task.selectedRows == null ? null : new Set(task.selectedRows);
  return new Set(
    task.batch?.rows
      .filter((row) => canImportRow(row) && (!saved || saved.has(row.rowNumber)))
      .map((row) => row.rowNumber),
  );
}
const normalized = (value: string) =>
  value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .replace(/万元|万/g, '');
export const accountFieldLabels: Record<string, string> = {
  loginName: '登录名',
  displayName: '姓名',
  roleCodes: '角色',
  province: '所属省分',
  city: '所属地市',
  email: '邮箱',
};
const aliases: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(accountFieldLabels).map(([name, label]) => [name, [label]])),
  是否在计收表中出现: ['是否在子辉的计收表出现', '是否同步到计收表'],
  '万悟平台排产（万元）': [
    '万悟工业智能体平台-政企运营平台预计下单金额',
    '万悟工业智能体平台排产（万元）',
  ],
  '工业大数据排产（万元）': [
    '工业大数据平台-政企运营平台预计下单金额',
    '工业大数据平台排产（万元）',
  ],
  '格物平台排产（万元）': [
    '格物工业互联网平台-政企运营平台预计下单金额',
    '格物工业互联网平台排产（万元）',
  ],
  '工业专网排产（万元）': ['工业专网产品收入排产', '5G工业专网排产（万元）'],
  '万悟工业智能体平台预计金额（万）': ['万悟预计金额（万）'],
  '工业大数据平台预计金额（万）': ['大数据预计金额（万）'],
  '格物工业互联网平台预计金额（万）': ['格物预计金额（万）'],
  '5G工业专网预计金额（万）': ['网络化预计金额（万）'],
  排产月份: ['月份', '排产月'],
  接口人: ['接口人姓名', '排产接口人'],
  省份: ['省分', '归属省分'],
  备注: ['备注（公有云账户key等）'],
  协作省份: ['协作省分'],
  省分: ['省份', '所属省份', '归属省分', '省公司'],
  地市: ['城市', '所属地市', '地市名称', '归属地市'],
  客户名称: ['客户', '客户单位', '客户公司'],
  客户所属行业: ['所属行业', '行业', '行业名称'],
  项目名称: ['项目名', '商机名称', '商机'],
  客户需求: ['项目建设内容', '建设内容', '项目内容', '项目需求', '需求'],
  签约主体: ['是否数科总投总签'],
  拟招标月份: ['拟招标日期', '预计招标月份'],
  首条项目进展: ['项目进展', '首次项目进展', '初始进展', '最新项目进展'],
  下一步动作: ['下一步计划', '下步动作', '下步计划'],
  项目负责人: ['负责人', '项目责任人', '责任人', '负责人员'],
  '项目总金额（万）': ['总金额', '项目金额', '预计总金额', '项目总金额（万元）'],
  项目阶段: ['阶段', '当前阶段', '生命周期'],
  三化类别: ['三化分类', '类别'],
  合同编号: ['合同号'],
  '签约金额（万）': ['签约金额', '合同金额'],
};
/** 旧职责列不能充当新的统一负责人字段。 */
export function allowedMappingSource(field: string, header: string) {
  return (
    field !== '项目负责人' ||
    !['省分负责人', '地市客户经理', '产品单位支撑专家'].some((name) =>
      normalized(sourceTitle(header)).includes(normalized(name)),
    )
  );
}
/** 与项目名称比对一样，综合 Jaro-Winkler 与编辑距离。 */
function headerSimilarity(a: string, b: string) {
  if (!a || !b) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const left: string[] = [];
  const right = new Set<number>();
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (a[i] === b[j] && !right.has(j)) {
        left.push(a[i]);
        right.add(j);
        break;
      }
    }
  }
  const matches = left.length;
  if (!matches) return 0;
  const ordered = [...right].sort((x, y) => x - y);
  const transposed = ordered.filter((j, i) => b[j] !== left[i]).length / 2;
  const jaro = (matches / a.length + matches / b.length + (matches - transposed) / matches) / 3;
  let prefix = 0;
  while (prefix < Math.min(4, a.length, b.length) && a[prefix] === b[prefix]) prefix++;
  const winkler = jaro > 0.7 ? jaro + prefix * 0.1 * (1 - jaro) : jaro;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        next[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
    }
    previous = next;
  }
  return (winkler + 1 - previous[b.length] / Math.max(a.length, b.length)) / 2;
}

const withoutColumn = (key: string) =>
  key
    .trim()
    .replace(/(?:（[A-Z]+列）)+$/, '')
    .trimEnd();
const cleanTitle = (title: string) =>
  title
    .replace(/^[*＊]/, '')
    .replace(/（(?:必填|选填|条件必填，.+?)，例：.+）$/s, '')
    .trim();
const sourceTitle = (key: string) => cleanTitle(withoutColumn(key));
export const isCategorySlot = (key: string) => /^三化类别[一二三四]$/.test(sourceTitle(key));

/** 先占用精确表头，再按源列顺序匹配带列号的同名表头和别名。 */
export function suggestMapping(fields: string[], headers: string[]) {
  const result: Record<string, string> = Object.fromEntries(fields.map((field) => [field, '']));
  const used = new Set<string>();
  for (const field of fields) {
    const exact = headers.find((header) => cleanTitle(header.trim()) === field);
    if (exact && !used.has(exact)) {
      result[field] = exact;
      used.add(exact);
    }
  }
  for (const field of fields) {
    if (result[field]) continue;
    const exact = headers.find(
      (header) => !used.has(header) && normalized(cleanTitle(header.trim())) === normalized(field),
    );
    if (exact) {
      result[field] = exact;
      used.add(exact);
    }
  }
  for (const field of fields)
    if (!result[field]) {
      const variants = [field, ...(aliases[field] ?? [])].map(normalized);
      const header = headers.find(
        (header) =>
          allowedMappingSource(field, header) &&
          !used.has(header) &&
          variants.includes(normalized(sourceTitle(header))),
      );
      if (header) {
        result[field] = header;
        used.add(header);
        continue;
      }
    }
  if (fields.includes('项目负责人')) {
    const candidates = fields
      .filter((field) => !result[field] && field !== '协作省份')
      .flatMap((field) =>
        headers
          .filter((header) => !used.has(header) && allowedMappingSource(field, header))
          .map((header) => ({
            field,
            header,
            score: headerSimilarity(normalized(field), normalized(sourceTitle(header))),
          })),
      )
      .filter(({ score }) => score >= 0.5)
      .sort((a, b) => b.score - a.score);
    for (const { field, header } of candidates) {
      if (!result[field] && !used.has(header)) {
        result[field] = header;
        used.add(header);
      }
    }
  }
  if (fields.includes('三化类别') && !result['三化类别'] && headers.some(isCategorySlot))
    result['三化类别'] = '__CATEGORY_SLOTS__';
  return result;
}
export function chooseSheet(task: ImportTask, name: string, rowNo?: number): ImportConfiguration {
  const sheet = task.inspection.sheets.find((sheet) => sheet.name === name);
  const candidates = sheet?.headerCandidates ?? [];
  const best = rowNo
    ? candidates.find((row) => row.rowNo === rowNo)
    : [...candidates].sort((a, b) => {
        const count = (headers: string[]) =>
          Object.values(suggestMapping(task.inspection.fields, headers)).filter(Boolean).length;
        return count(b.headers) - count(a.headers) || a.rowNo - b.rowNo;
      })[0];
  return {
    sheetName: name,
    headerRowNo: best?.rowNo ?? null,
    fieldMapping: suggestMapping(task.inspection.fields, best?.headers ?? []),
  };
}
export function downloadWorkbook(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export type ImportRow = ImportBatch['rows'][number];

/** 固定必填列缺少映射时不允许离开第二步；条件字段由服务端再次核对整份文件。 */
export function missingMappings(
  task: ImportTask,
  configuration: ImportConfiguration,
  requiredAmountFields: string[] = [],
): string[] {
  const result = task.fieldRules
    .filter((rule) => rule.requirement === 'REQUIRED' && !configuration.fieldMapping[rule.name])
    .map((rule) => rule.name);
  if (
    task.fieldRules.some((rule) => rule.name === '项目总金额（万）') &&
    !task.fieldRules
      .filter((rule) => rule.name.endsWith('预计金额（万）'))
      .some((rule) => configuration.fieldMapping[rule.name])
  )
    result.push('至少一项三化预计金额');
  if (
    requiredAmountFields.length &&
    !requiredAmountFields.some((field) => configuration.fieldMapping[field])
  )
    result.push('至少一项排产金额');
  return result;
}
