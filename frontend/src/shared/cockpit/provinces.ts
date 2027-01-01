export const MAINLAND_PROVINCES: readonly string[] =
  '北京市 天津市 河北省 山西省 内蒙古自治区 辽宁省 吉林省 黑龙江省 上海市 江苏省 浙江省 安徽省 福建省 江西省 山东省 河南省 湖北省 湖南省 广东省 广西壮族自治区 海南省 重庆市 四川省 贵州省 云南省 西藏自治区 陕西省 甘肃省 青海省 宁夏回族自治区 新疆维吾尔自治区'.split(
    ' ',
  );
const mainland = MAINLAND_PROVINCES;
export const canonical = (name: string) =>
  name.replace(/(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/, '');

type Amounts = { planned: string; recognized: string; rate: string | null };
type Plan = { name: string; province: boolean; total: Amounts };
type Revenue = { name: string; geographic: boolean; total: { total: string } };

function complete(byName: Map<string, Amounts>) {
  return mainland
    .map((name) => {
      const { planned, recognized, rate } = byName.get(canonical(name)) ?? {
        planned: '0',
        recognized: '0',
        rate: null,
      };
      return {
        name,
        planned,
        recognized,
        rate:
          rate !== null
            ? Number(rate)
            : Number(planned) > 0
              ? (Number(recognized) / Number(planned)) * 100
              : null,
      };
    })
    .sort(
      (a, b) =>
        Number(b.recognized) - Number(a.recognized) ||
        Number(b.planned) - Number(a.planned) ||
        canonical(a.name).localeCompare(canonical(b.name), 'zh-CN'),
    );
}
export function schedulingRows(rows: Plan[]) {
  return complete(new Map(rows.filter((r) => r.province).map((r) => [canonical(r.name), r.total])));
}
export function nationalRows({ nationalProvinces }: { nationalProvinces: Revenue[] }) {
  return complete(
    new Map(
      nationalProvinces
        .filter((r) => r.geographic)
        .map((r) => [canonical(r.name), { planned: '0', recognized: r.total.total, rate: null }]),
    ),
  );
}
