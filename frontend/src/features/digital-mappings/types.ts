export const TARGET_PLATFORMS = ['格物工业互联网平台', '工业大数据平台'] as const;
export type TargetPlatform = (typeof TARGET_PLATFORMS)[number];
export interface MappingFormValues {
  productName: string;
  targetPlatform: TargetPlatform;
  remark?: string;
}
export interface DigitalProductMapping extends MappingFormValues {
  id: string;
  version: number;
  enabled: boolean;
  updatedBy: string;
  updatedAt: string;
}
