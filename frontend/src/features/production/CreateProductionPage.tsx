import { useLedgerSaved } from '../../shared/ui/ledgerRefresh';
import { Alert, App, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { productionApi, type Reference } from './api';
import { useProductionListReturn } from './hooks/useProductionListReturn';
import { PlanForm } from './PlanForm';

export function CreateProductionPage() {
  const { message: antdMessage } = App.useApp();
  const backTo = useProductionListReturn();
  const ledgerSaved = useLedgerSaved();
  const navigate = useNavigate();
  const [reference, setReference] = useState<Reference | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    productionApi
      .reference()
      .then((ref) => {
        if (active) setReference(ref);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : '加载失败');
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      className="ndi-antd-scope"
      data-testid="create-production-page"
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      {error ? (
        <Alert type="error" showIcon title={error} />
      ) : !reference ? (
        <div style={{ textAlign: 'center', padding: 32 }}>
          <Spin />
        </div>
      ) : !reference.writable ? (
        <Alert type="error" showIcon title="当前账号仅可查看排产计划。" />
      ) : (
        <PlanForm
          reference={reference}
          onCancel={() => void navigate(backTo)}
          onSave={async (values) => {
            await productionApi.create(values);
            ledgerSaved();
            antdMessage.success('排产记录已创建');
            void navigate(backTo, { replace: true });
          }}
        />
      )}
    </section>
  );
}
