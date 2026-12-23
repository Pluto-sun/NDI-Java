// TODO(API): SLICE-03 接入批量软删并返回真实审批结果。
export const formalProjectsMockApi = {
  async batchSoftDelete(_ids: string[]): Promise<void> {
    throw new Error('批量删除接口尚未接入');
  },
};
