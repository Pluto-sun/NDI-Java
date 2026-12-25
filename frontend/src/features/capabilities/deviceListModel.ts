export const root = '/api/v1/capability/gewu-devices';
export type Row = {
  id: string;
  version: number;
  deploymentId: string;
  month: string;
  provinceName: string;
  cityName: string;
  customerName: string;
  projectName: string;
  reviewerName: string;
  industry: string;
  fields: Record<string, string>;
  updatedAt?: string | null;
};
export type Device = {
  id: string;
  deploymentId: string;
  month: string;
  fields: Record<string, string>;
  version: number;
};
export type Reference = {
  provinces: { id: string; name: string }[];
  cities: { id: string; provinceId: string; name: string }[];
  canMaintain: boolean;
};
export type Listing = {
  items: Row[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  canMaintain: boolean;
};
