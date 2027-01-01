import { currentLiveReference } from '../../shared/liveAgentFields';
import { jsonBody, requestAt } from '../../shared/api/http';
export interface PromotionEntry {
  id: string;
  provinceId: string;
  version: number;
  fields: Record<string, string>;
  promotionAllowed?: boolean;
}
export interface PromotionReference {
  provinces: { id: string; name: string }[];
  fields: string[];
  required: string[];
  options: Record<string, string[]>;
  months: string[];
}
export const liveReference = (signal: AbortSignal) =>
  requestAt<PromotionReference>('/api/v1/capability/agents-live', '/reference-data', {
    signal,
  }).then(currentLiveReference);
export const promoteLive = (
  source: PromotionEntry,
  provinceId: string,
  fields: Record<string, string>,
  signal: AbortSignal,
) =>
  requestAt<PromotionEntry>('/api/v1/capability/agents-development', `/${source.id}/promote-live`, {
    method: 'POST',
    signal,
    ...jsonBody({ version: source.version, entry: { provinceId, fields } }),
  });
