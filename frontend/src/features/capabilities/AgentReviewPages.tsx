import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';

import { ReviewDetail } from './ReviewDetail';
import { ReviewImport } from './ReviewImport';
import { ReviewList } from './ReviewList';
import { importReferenceLoad, referenceLoad } from './reviewModel';
export { canReadAgentReviews } from './reviewModel';
export function AgentReviewPages({
  mode,
  accountId,
}: {
  mode: 'list' | 'detail' | 'import';
  accountId: string;
}) {
  const reference = useLiveQuery(
    mode === 'import' ? importReferenceLoad : referenceLoad,
    '评审权限加载失败',
  );
  if (reference.error) return <Feedback tone="error">{reference.error}</Feedback>;
  if (!reference.data) return <Loading />;
  if (mode === 'detail') return <ReviewDetail reference={reference.data} />;
  if (mode === 'import' && !reference.data.canImport)
    return <Feedback tone="error">当前账号无评审导入权限。</Feedback>;
  if (mode === 'import') return <ReviewImport reference={reference.data} />;
  return <ReviewList reference={reference.data} accountId={accountId} />;
}
