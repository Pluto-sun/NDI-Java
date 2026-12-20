import { Alert, Button, Form, Space } from 'antd';
import { Link } from 'react-router-dom';
import { CreateProjectBasicsSection } from './components/CreateProjectBasicsSection';
import { CreateProjectPlanSection } from './components/CreateProjectPlanSection';
import { ProjectDraftsCard } from './components/ProjectDraftsCard';
import { useCreateProjectForm } from './hooks/useCreateProjectForm';
import type { ProjectUser, ReferenceData } from '../../shared/projects/types';

export function CreateProjectPage({
  me,
  reference,
}: {
  me: ProjectUser;
  reference: ReferenceData;
}) {
  const model = useCreateProjectForm(me, reference);

  return (
    <section
      className="ndi-antd-scope"
      data-testid="create-project-page"
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <ProjectDraftsCard
        drafts={model.drafts}
        draftPage={model.draftPage}
        draftBusy={model.draftBusy}
        onPageChange={model.setDraftPage}
        onRestore={(draft) => void model.restoreDraft(draft)}
        onDelete={(draft) => void model.deleteDraft(draft)}
      />

      <Form
        layout="vertical"
        aria-labelledby="project-basics-title"
        onFinish={() => void model.submit()}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <CreateProjectBasicsSection
          reference={reference}
          canSelectProvince={model.canSelectProvince}
          provinceId={model.provinceId}
          province={model.province}
          selectableProvinces={model.selectableProvinces}
          cities={model.cities}
          isCity={model.isCity}
          needsDistrictAssignment={model.needsDistrictAssignment}
          cityId={model.cityId}
          collaborationProvinceId={model.collaborationProvinceId}
          projectName={model.projectName}
          customerName={model.customerName}
          industryCode={model.industryCode}
          projectIndustries={model.projectIndustries}
          coCreationBenchmark={model.coCreationBenchmark}
          totalAmount={model.totalAmount}
          customerNeed={model.customerNeed}
          remark={model.remark}
          candidate={model.candidate}
          checking={model.checking}
          confirmNew={model.confirmNew}
          duplicateReason={model.duplicateReason}
          onSelectProvince={(val) => {
            model.setSelectedProvince(val);
            model.setCityId('');
            model.resetDuplicateState();
          }}
          onSelectCity={(val) => {
            model.setCityId(val);
            model.resetDuplicateState();
          }}
          onChangeCollaborationProvince={model.setCollaborationProvinceId}
          onChangeProjectName={(val) => {
            model.setProjectName(val);
            model.resetDuplicateState();
          }}
          onCheckDuplicate={() => void model.checkDuplicate()}
          onChangeCustomerName={model.setCustomerName}
          onChangeIndustryCode={model.setIndustryCode}
          onChangeCoCreationBenchmark={model.setCoCreationBenchmark}
          onChangeTotalAmount={model.setTotalAmount}
          onChangeCustomerNeed={model.setCustomerNeed}
          onChangeRemark={model.setRemark}
          onChangeConfirmNew={model.setConfirmNew}
          onChangeDuplicateReason={model.setDuplicateReason}
        />

        <CreateProjectPlanSection
          reference={reference}
          responsibleText={model.responsibleText}
          signingSubjectCode={model.signingSubjectCode}
          plannedBidMonth={model.plannedBidMonth}
          applicationScenarioCodes={model.applicationScenarioCodes}
          categories={model.categories}
          initialProgress={model.initialProgress}
          nextAction={model.nextAction}
          onChangeResponsibleText={model.setResponsibleText}
          onChangeSigningSubjectCode={model.setSigningSubjectCode}
          onChangePlannedBidMonth={model.setPlannedBidMonth}
          onChangeApplicationScenarioCodes={model.setApplicationScenarioCodes}
          onChangeCategories={model.setCategories}
          onChangeInitialProgress={model.setInitialProgress}
          onChangeNextAction={model.setNextAction}
        />

        {model.error && <Alert type="error" showIcon title={model.error} />}
        {model.notice && <Alert type="success" showIcon title={model.notice} />}

        <div
          style={{
            position: 'sticky',
            bottom: 0,
            zIndex: 10,
            backgroundColor: '#FFFFFF',
            borderTop: '1px solid #EAECEF',
            padding: '10px 0 2px',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <Space orientation="horizontal" size={8}>
            <Link
              to="/projects"
              className="ant-btn ant-btn-default ant-btn-color-default ant-btn-variant-outlined"
              style={{ display: 'inline-flex', alignItems: 'center' }}
            >
              取消
            </Link>
            <Button
              disabled={model.draftBusy || model.busy}
              loading={model.draftBusy}
              onClick={() => void model.saveDraft()}
            >
              {model.draftBusy ? '保存中…' : model.draftId ? '更新草稿' : '保存草稿'}
            </Button>
            <Button type="primary" htmlType="submit" loading={model.busy} disabled={model.busy}>
              {model.busy ? '正在创建…' : '创建项目'}
            </Button>
          </Space>
        </div>
      </Form>
    </section>
  );
}
