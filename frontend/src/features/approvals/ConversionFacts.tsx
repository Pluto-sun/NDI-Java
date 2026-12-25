import { Descriptions } from 'antd';

interface Signing {
  bizNoFallback?: boolean;
  refNo: string;
  sourceOrg: string;
  sourceProvince: string;
  contractAmount: number;
  products: Record<'net5g' | 'gewu' | 'bigData' | 'wangwu', number>;
}

export function ConversionFacts({
  item,
}: {
  item: { requestType: string; conversionPayload?: Signing };
}) {
  const data = item.conversionPayload;
  if (!data) return null;
  return (
    <Descriptions size="small" bordered column={2} title="转正式项目申请（万元）">
      <Descriptions.Item label="合同编号">
        {data.refNo}
        {data.bizNoFallback ? '（业务编号兜底）' : ''}
      </Descriptions.Item>
      <Descriptions.Item label="合同签约总金额">{data.contractAmount}</Descriptions.Item>
      <Descriptions.Item label="签约项目来源组织">{data.sourceOrg}</Descriptions.Item>
      <Descriptions.Item label="签约项目来源省分">{data.sourceProvince}</Descriptions.Item>
      <Descriptions.Item label="5G工业专网">{data.products.net5g}</Descriptions.Item>
      <Descriptions.Item label="格物工业互联网平台">{data.products.gewu}</Descriptions.Item>
      <Descriptions.Item label="工业大数据平台">{data.products.bigData}</Descriptions.Item>
      <Descriptions.Item label="万悟工业智能体平台">{data.products.wangwu}</Descriptions.Item>
    </Descriptions>
  );
}
