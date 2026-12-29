import { Button } from 'antd';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AppModal } from '../ui/AppModal';
import { ImportWizardModal } from './ImportWizardModal';
import { useImportTask } from './useImportTask';
import { ImportUpload } from './ImportUpload';
import { ImportReview } from './ImportReview';
import { ImportResult } from './ImportResult';
import { Feedback } from '../ui/Feedback';
import { dateTime } from '../ui/format';
import { ImportWizardProvider, type ImportWizardConfig } from './context';
import { ImportFieldMapping } from './ImportFieldMapping';
import { ImportRowDialog } from './ImportRowDialog';
type ImportHeading = (busy: boolean) => ReactNode;

export function ImportWizardPage({
  config,
  renderHeading,
}: {
  config: ImportWizardConfig;
  renderHeading?: ImportHeading;
}) {
  return (
    <ImportWizardProvider value={config}>
      <ImportWizardContent renderHeading={renderHeading} />
    </ImportWizardProvider>
  );
}
function ImportWizardContent({ renderHeading }: { renderHeading?: ImportHeading }) {
  const state = useImportTask();
  const {
    blocking,
    confirming,
    setConfirming,
    config,
    projectsApi,
    closeRoute,
    wizardBody,
    task,
    setTask,
    current,
    configuration,
    configRef,
    selected,
    selectedRef,
    pending,
    setPending,
    loading,
    busy,
    saving,
    error,
    completed,
    editor,
    setEditor,
    saveFailed,
    install,
    persist,
    changeConfiguration,
    action,
    move,
    close,
    startOver,
    confirm,
    batchUpdated,
    step,
    batch,
    requiredAmountFields,
    missing,
    selectionError,
    canConfirm,
  } = state;
  return (
    <section className="import-entry">
      {blocking.overlay}
      {!closeRoute && (
        <>
          <h1>{config.title}导入</h1>
          <p>{config.entryHint ?? `从${config.title}新增页面开始导入 Excel。`}</p>
        </>
      )}

      <ImportWizardModal
        open
        mapping
        step={pending?.step ?? step}
        completed={!!completed}
        footer={
          !loading && !pending && !completed ? (
            <>
              {step > 1 && (
                <Button
                  disabled={busy || saving > 0 || batch?.status === 'CONFIRMING'}
                  onClick={() => void move(step - 1)}
                >
                  上一步
                </Button>
              )}
              {step < 3 ? (
                <Button
                  type="primary"
                  disabled={
                    busy ||
                    saving > 0 ||
                    !task ||
                    !configuration.sheetName ||
                    !configuration.headerRowNo ||
                    (step === 2 && missing.length > 0)
                  }
                  onClick={() => void move(step + 1)}
                >
                  {busy ? '处理中…' : step === 1 ? '下一步：字段映射' : '下一步：开始预检'}
                </Button>
              ) : (
                <Button
                  type="primary"
                  data-testid="import-wizard-confirm"
                  disabled={busy || saving > 0 || !canConfirm}
                  onClick={() =>
                    config.renderConfirmation ||
                    config.confirmationMessage ||
                    (batch && config.strongConfirmation?.(batch, selected))
                      ? setConfirming(true)
                      : void confirm()
                  }
                >
                  {busy ? '正在导入…' : `确认导入 ${selected.size} 行并结束任务`}
                </Button>
              )}
            </>
          ) : null
        }
        submitting={busy}
        onCancel={() => void close()}
        title={renderHeading ? renderHeading(busy || saving > 0) : `Excel ${config.title}导入`}
        closeLabel={`关闭Excel ${config.title}导入`}
        data-testid="import-wizard"
      >
        <div className="import-wizard" ref={wizardBody} aria-busy={busy}>
          {error && (
            <Feedback tone="error">
              {error}
              <Button
                type="link"
                disabled={busy || saving > 0}
                onClick={() =>
                  void action(async () => {
                    const result = await projectsApi.importTask();
                    saveFailed.current = false;
                    setPending(result);
                    if (!result) {
                      current.current = null;
                      setTask(null);
                    }
                  })
                }
              >
                重新读取任务
              </Button>
              {task && (
                <Button
                  type="link"
                  disabled={busy || saving > 0}
                  onClick={() =>
                    void action(async () => {
                      await persist(configRef.current, selectedRef.current);
                    })
                  }
                >
                  重试暂存
                </Button>
              )}
            </Feedback>
          )}
          {loading ? (
            <p role="status">正在读取未完成任务…</p>
          ) : pending ? (
            <section aria-label="恢复导入任务">
              <h2 tabIndex={-1}>存在未完成的导入任务</h2>
              <p>
                {pending.fileName} · 上次停留在第 {pending.step} 步
              </p>
              <p className="subtle">
                {dateTime(pending.updatedAt)}。继续可恢复原步骤和修改；从头导入会放弃该任务。
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
                <Button
                  disabled={busy || pending.batch?.status === 'CONFIRMING'}
                  onClick={() => void startOver()}
                >
                  从头导入
                </Button>
                <Button
                  type="primary"
                  disabled={busy}
                  onClick={() => {
                    install(pending);
                    setPending(null);
                  }}
                >
                  继续完成导入
                </Button>
              </div>
            </section>
          ) : completed ? (
            <ImportResult {...state} />
          ) : (
            <>
              <p className="import-save-state" role="status">
                {saving
                  ? '正在自动暂存…'
                  : task
                    ? `已暂存 · ${dateTime(task.updatedAt)}`
                    : '上传后自动暂存；每次只保留一项未完成任务。'}
              </p>
              {step === 1 && <ImportUpload {...state} />}{' '}
              {step === 2 && task && (
                <ImportFieldMapping
                  task={task}
                  configuration={configuration}
                  disabled={busy}
                  onChange={changeConfiguration}
                />
              )}
              {step === 3 && <ImportReview {...state} />}{' '}
              {step === 2 && missing.length > 0 && (
                <Feedback tone="error">
                  请先映射必填字段：
                  {missing.map((field) => config.fieldLabel?.(field) ?? field).join('、')}
                </Feedback>
              )}
              {step === 3 && !canConfirm && selected.size > 0 && batch?.status === 'PREVIEWED' && (
                <p className="subtle">
                  {selectionError || '请先处理所选行的相似项目提示，或取消选择相关行。'}
                </p>
              )}
            </>
          )}
        </div>
      </ImportWizardModal>
      {confirming &&
        (() => {
          if (config.renderConfirmation)
            return config.renderConfirmation({
              count: selected.size,
              disabled: busy || !canConfirm,
              cancel: () => setConfirming(false),
              submit: (payload) => {
                setConfirming(false);
                void confirm(payload);
              },
            });
          const strong = batch ? config.strongConfirmation?.(batch, selected) : null;
          return (
            <AppModal
              open
              title={strong?.title ?? '确认整月替换'}
              submitting={busy}
              okDisabled={!canConfirm}
              okText={strong?.okText ?? '确认替换并导入'}
              okDanger={strong?.danger}
              data-testid={strong?.testId}
              onCancel={() => setConfirming(false)}
              onOk={() => {
                setConfirming(false);
                void confirm();
              }}
            >
              {strong?.content ?? config.confirmationMessage}
            </AppModal>
          );
        })()}
      {editor && task && batch && (
        <ImportRowDialog
          key={`${editor.row.rowNumber}-${editor.mode}`}
          batchId={batch.batchId}
          row={editor.row}
          fieldOrder={task.fieldRules.map(({ name }) => name)}
          hiddenFields={requiredAmountFields.filter((field) => !configuration.fieldMapping[field])}
          mode={editor.mode}
          onClose={() => setEditor(null)}
          onSaved={batchUpdated}
        />
      )}
      {!closeRoute && (
        <Link to={config.backTo}>{config.backLabel ?? `返回${config.title}创建`}</Link>
      )}
    </section>
  );
}
