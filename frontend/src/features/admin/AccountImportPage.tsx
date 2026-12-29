import { Input, Space, Typography } from 'antd';
import { useState } from 'react';
import { useLiveQuery } from '../../shared/api/useLiveQuery';
import { ImportWizardPage } from '../../shared/imports/ImportWizardPage';
import { accountFieldLabels } from '../../shared/imports/importWizard';
import { tabularImportApi } from '../../shared/imports/tabularImportApi';
import type { ImportWizardConfig } from '../../shared/imports/context';
import { AppModal } from '../../shared/ui/AppModal';
import { Feedback, Loading } from '../../shared/ui/Feedback';
import { adminApi } from './api';
import { accountOptions, passwordError } from './accountImport';

const api = tabularImportApi('/api/v1/admin/users', undefined, '/import');
type ConfirmationProps = Parameters<NonNullable<ImportWizardConfig['renderConfirmation']>>[0];

function AccountConfirmation({ count, disabled, submit, cancel }: ConfirmationProps) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const error = passwordError(password, repeat);
  return (
    <AppModal
      open
      title={`确认导入 ${count} 个账号`}
      okText="确认导入"
      data-testid="admin-accounts-import-dialog"
      actionTestIds={{
        submit: 'admin-accounts-import-submit',
        cancel: 'admin-accounts-import-cancel',
      }}
      okDisabled={disabled || !!error}
      onCancel={cancel}
      onOk={() => {
        if (!disabled && !error) submit({ initialPassword: password });
      }}
    >
      <Space orientation="vertical" style={{ width: '100%' }}>
        <p>仅创建已勾选的账号并立即启用。其余行将放弃。</p>
        <label>
          初始默认密码
          <Input.Password
            aria-label="初始默认密码"
            autoComplete="new-password"
            data-testid="admin-accounts-import-password-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label>
          再次输入确认密码
          <Input.Password
            aria-label="再次输入确认密码"
            autoComplete="new-password"
            data-testid="admin-accounts-import-password-confirm-input"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
          />
        </label>
        {error && (
          <Typography.Text role="status" type={password || repeat ? 'danger' : 'secondary'}>
            {error}
          </Typography.Text>
        )}
      </Space>
    </AppModal>
  );
}

export function AccountImportPage() {
  const { data, error } = useLiveQuery(adminApi.configuration, '省市和角色加载失败');
  if (!data) return error ? <Feedback tone="error">{error}</Feedback> : <Loading />;
  return (
    <ImportWizardPage
      config={{
        api,
        title: '账号',
        templateKey: 'ACCOUNTS',
        backTo: '/admin/accounts',
        backLabel: '返回账号列表',
        entryHint: '仅支持新增账号。',
        amountFields: [],
        rowTitleFields: ['displayName', 'loginName', 'roleCodes'],
        rowLocationFields: ['province', 'city'],
        fieldLabel: (field) => accountFieldLabels[field] ?? field,
        ...accountOptions(data),
        renderConfirmation: (props) => <AccountConfirmation {...props} />,
        noDuplicateMessage: '账号校验通过',
        uploadHint:
          '从模板第 3 行开始填写，请勿添加密码列。仅省分角色可多选，系统管理员请单独新建。',
        previewHint: '仅新增账号，不覆盖已有账号。全国性角色和接口人的省市将被忽略。',
      }}
    />
  );
}
