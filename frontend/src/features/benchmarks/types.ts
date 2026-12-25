import type { Page } from '../../shared/api/http';

export interface BenchmarkPage extends Page<BenchmarkRow> {
  provinces: { id: string; name: string }[];
}

export type BenchmarkEntityType = 'FORMAL' | 'OPPORTUNITY';
export interface BenchmarkTarget {
  entityType: BenchmarkEntityType;
  id: string;
  version: number;
}
export interface BenchmarkRow extends BenchmarkTarget {
  name: string;
  refOrStage: string;
  province: string;
  customerName: string;
  benchmark: boolean;
  updatedAt?: string | null;
}
export interface BenchmarkAuditLog {
  id: string;
  time: string;
  actor: string;
  target: string;
  change: string;
}
