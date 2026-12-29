export type Status = 'EVALUATING' | 'ADOPTED' | 'RESOLVED' | 'REJECTED' | null;
export type Category = 'BUG' | 'SUGGESTION';
export type Screenshot = { id: string; originalName: string };
export type Feedback = {
  id: string;
  submittedAt: string;
  category: Category;
  content: string;
  images: Screenshot[];
  status: Status;
  adminReply: string | null;
};
export type AdminFeedback = Feedback & {
  versionNo: number;
  displayName: string;
  loginName: string;
  roleLabels: string[];
  organizationScopeLabel: string;
  pagePath: string | null;
  userAgent: string | null;
};
