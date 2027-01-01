import { useLedgerSaved } from '../../../shared/ui/ledgerRefresh';
import { App } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { refreshNotificationCounts } from '../../../shared/events/notificationEvents';
import { projectsApi } from '../../../shared/projects/api';
import type {
  ProjectDetail,
  ProjectMilestone,
  ProjectProgress,
} from '../../../shared/projects/types';

export interface ProgressDraft {
  content: string;
  nextAction: string;
  progressDate: string;
  ownerName: string;
  dueDate: string;
}

const EMPTY_PROGRESS_DRAFT: ProgressDraft = {
  content: '',
  nextAction: '',
  progressDate: '',
  ownerName: '',
  dueDate: '',
};

export function useProjectDetail(id: string | undefined) {
  const { message } = App.useApp();
  const ledgerSaved = useLedgerSaved();
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [progress, setProgress] = useState<ProjectProgress[]>([]);
  const [milestones, setMilestones] = useState<ProjectMilestone[]>([]);
  const [draft, setDraft] = useState<ProgressDraft>(EMPTY_PROGRESS_DRAFT);
  const [correcting, setCorrecting] = useState<ProjectProgress | null>(null);
  const [error, setError] = useState('');
  const [initialDraft, setInitialDraft] = useState(EMPTY_PROGRESS_DRAFT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [project, progresses, stageHistory] = await Promise.all([
        projectsApi.detail(id),
        projectsApi.progresses(id),
        projectsApi.milestones(id),
      ]);
      setDetail(project);
      setProgress(progresses.items);
      setMilestones(stageHistory.items);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '项目加载失败');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function appendProgress() {
    if (!id) return;
    if (!draft.content.trim() || !draft.nextAction.trim()) {
      setError('请填写进展内容和下一步动作。');
      return;
    }
    setSaving(true);
    setError('');

    try {
      await projectsApi.appendProgress(id, {
        progressContent: draft.content.trim(),
        nextAction: draft.nextAction.trim(),
        correctsProgressId: correcting?.id,
        progressDate: draft.progressDate || undefined,
        ownerName: draft.ownerName.trim() || undefined,
        dueDate: draft.dueDate || undefined,
      });
      setDraft(EMPTY_PROGRESS_DRAFT);
      setInitialDraft(EMPTY_PROGRESS_DRAFT);
      setCorrecting(null);
      ledgerSaved();
      await load();

      message.success('项目进展已保存。');
      refreshNotificationCounts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '进展保存失败');
    } finally {
      setSaving(false);
    }
  }

  function startCorrect(item: ProjectProgress, fallbackDate: string) {
    setCorrecting(item);
    const original = {
      content: item.progressContent,
      nextAction: item.nextAction,
      progressDate: item.progressDate ?? fallbackDate,
      ownerName: item.ownerName ?? '',
      dueDate: item.dueDate ?? '',
    };
    setDraft(original);
    setInitialDraft(original);
  }

  function cancelCorrect() {
    setCorrecting(null);
    setDraft(EMPTY_PROGRESS_DRAFT);
    setInitialDraft(EMPTY_PROGRESS_DRAFT);
  }

  return {
    detail,
    setDetail,
    progress,
    milestones,
    draft,
    setDraft,
    correcting,
    error,
    dirty: JSON.stringify(initialDraft) !== JSON.stringify(draft),
    loading,
    saving,
    appendProgress,
    startCorrect,
    cancelCorrect,
  };
}
