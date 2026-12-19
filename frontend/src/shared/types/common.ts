export interface CodeLabel {
  code: string;
  label: string;
}

export interface ProvinceOption {
  id: string;
  name: string;
  municipality?: boolean;
}

export interface CityOption {
  id: string;
  provinceId: string;
  name: string;
  legacyMunicipalityCity?: boolean;
}

export interface ProjectUser {
  id: string;
  displayName: string;
  provinceId: string | null;
  cityId: string | null;
  roleCodes: string[];
  reviewerProvinceIds: string[];
}

export interface IdentityUserView extends ProjectUser {
  readonly roleLabels: readonly string[];
  readonly organizationScopeLabel: string;
  loginName: string;
  email: string | null;
}

export interface CurrentProjectUser extends IdentityUserView {
  permissions: string[];
}

export interface ReferenceData {
  readableProvinceIds: string[];
  readableCityIds: string[];
  provinces: ProvinceOption[];
  cities: CityOption[];
  industries: CodeLabel[];
  categories: CodeLabel[];
  stages: CodeLabel[];
  applicationScenarios: CodeLabel[];
}

export type InitiatorLevel = 'CITY' | 'PROVINCE';
export type DocumentPurpose = 'GENERAL' | 'CUSTOMER_SOLUTION' | 'AWARD_NOTICE';

export interface ProjectDocument {
  id: string;
  purposeCode: DocumentPurpose;
  originalName: string;
  mediaType: string;
  byteSize: number;
  completedAt: string;
}

export interface UploadIntent {
  documentId: string;
  method: string;
  uploadUrl: string;
  requiredHeaders: Record<string, string>;
}
