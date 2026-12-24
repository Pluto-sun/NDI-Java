import { AppModal, type AppModalProps } from '../ui/AppModal';
import { ImportStepsShell } from '../ui/ImportStepsShell';
import './importWizard.css';

type Props = Omit<AppModalProps, 'width' | 'styles' | 'maskClosable' | 'className'> & {
  step: number;
  completed: boolean;
  mapping?: boolean;
};

export function ImportWizardModal({
  step,
  completed,
  mapping,
  children,
  'data-testid': testId = 'import-wizard',
  ...props
}: Props) {
  return (
    <AppModal
      {...props}
      data-testid={testId}
      width={960}
      maskClosable={false}
      className="ndi-import-modal"
      styles={{ body: { maxHeight: 'none', overflow: 'hidden' } }}
    >
      <ImportStepsShell step={step} completed={completed} mapping={mapping}>
        <div
          key={mapping ? (completed ? 'result' : step) : undefined}
          className="import-step-content"
        >
          {children}
        </div>
      </ImportStepsShell>
    </AppModal>
  );
}
