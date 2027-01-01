import { requestAt } from '../../shared/api/http.ts';
import { root } from './intelligenceModel.ts';

export function deleteLiveAgentTokenScreenshot(agent: string, token: string, document: string) {
  return requestAt<null>(root('agents-live'), `/${agent}/tokens/${token}/screenshot/${document}`, {
    method: 'DELETE',
  });
}
