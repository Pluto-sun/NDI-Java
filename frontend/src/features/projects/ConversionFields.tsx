import { Col, Form, Select } from 'antd';
import { useEffect, useState } from 'react';
import { projectsApi } from '../../shared/projects/api';
import type { ProjectSummary, ProjectUser, ProjectDocument } from '../../shared/projects/types';

export function ConversionFields({ source }: { source: Omit<ProjectSummary, 'version'> }) {
  const [reviewers, setReviewers] = useState<ProjectUser[]>([]);
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    Promise.all([
      projectsApi.stageApprovers(source.provinceId, source.cityId),
      projectsApi.documents(source.id),
    ])
      .then(([users, files]) => {
        if (!active) return;
        setReviewers(users);
        setDocuments(files.filter((file) => file.purposeCode === 'AWARD_NOTICE'));
        if (!users.length) setError('当前商机没有可选审批人');
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : '审批选项加载失败，请重新打开');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [source.id, source.provinceId, source.cityId]);
  return (
    <>
      <Col span={12}>
        <Form.Item
          name="approverId"
          label="指定审批人"
          help={error || undefined}
          rules={[{ required: true, message: '请选择审批人' }]}
        >
          <Select
            loading={loading}
            options={reviewers.map((user) => ({ value: user.id, label: user.displayName }))}
          />
        </Form.Item>
      </Col>
      <Col span={12}>
        <Form.Item name="evidenceDocumentId" label="中标通知书">
          <Select
            allowClear
            loading={loading}
            placeholder="不附材料"
            options={documents.map((file) => ({ value: file.id, label: file.originalName }))}
          />
        </Form.Item>
      </Col>
    </>
  );
}
