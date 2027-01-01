import { currentLiveReference } from '../../shared/liveAgentFields';
import { useCallback } from 'react';
import { requestAt } from '../../shared/api/http';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { Feedback, Loading } from '../../shared/ui/Feedback';

import { IntelligenceImport } from './IntelligenceImport';
import { RecordDetail } from './RecordDetail';
import { RecordList } from './RecordList';
import { Kind, Reference, root } from './intelligenceModel';
export { intelligenceTitles } from './intelligenceModel';
export function IntelligencePages(
  props: { kind: Kind } & (
    { mode: 'list'; accountId: string; admin: boolean } | { mode: 'detail' | 'import' }
  ),
) {
  const { kind, mode } = props;
  const referencePath = mode === 'import' ? '/reference-data?purpose=import' : '/reference-data';
  const load = useCallback(
    (signal: AbortSignal) =>
      requestAt<Reference>(root(kind), referencePath, { signal }).then((data) =>
        kind === 'agents-live' ? currentLiveReference(data) : data,
      ),
    [kind, referencePath],
  );
  const reference = useLiveQuery(load, '组织字典加载失败');
  if (reference.error) return <Feedback tone="error">{reference.error}</Feedback>;
  const ref = reference.data;
  if (!ref) return <Loading />;
  if (mode === 'import') return <IntelligenceImport kind={kind} refData={ref} />;
  if (mode === 'detail') return <RecordDetail kind={kind} reference={ref} />;
  if (props.mode === 'list')
    return (
      <RecordList kind={kind} reference={ref} admin={props.admin} accountId={props.accountId} />
    );
  return null;
}
