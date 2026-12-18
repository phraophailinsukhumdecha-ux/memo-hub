export type MemoFieldType =
  | 'text' | 'textarea' | 'number' | 'date' | 'select' | 'email'
  | 'section_title'
  | 'company_header'
  | 'checkbox_group'
  | 'dropdown_select'
  | 'memo_type'
  | 'form_row'
  | 'body_text'
  | 'approval_grid'
  | 'attachment';

export interface User {
  id: string;
  username: string;
  password?: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
  department?: string;
  position?: string;
  isApprover?: boolean;
  /** Last time the account was seen active (heartbeat) — used for online status. */
  lastSeenAt?: Date | null;
  /** Last successful sign-in. */
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Group {
  id: string;
  name: string;
  type: 'standard' | 'approve';
  description?: string;
  members: { userId: string; role: 'head' | 'member' }[];
  createdAt: Date;
  updatedAt: Date;
}

export type MemoTextAlign = 'left' | 'center' | 'right' | 'justify';

export interface MemoTypography {
  fontFamily?: string;
  baseFontSize?: number;
  lineHeight?: number;
  textAlign?: MemoTextAlign;
  boldLabels?: boolean;
  boldBody?: boolean;
}

export interface MemoTemplate {
  id: string;
  name: string;
  description?: string;
  typography?: MemoTypography;
  fields: MemoField[];
  conditionId?: string;
  /** Checkers that are always included (in this order) for this template. */
  fixedCheckerIds?: string[];
  /** Allow the same person to be both checker and approver on this template. */
  allowCheckerApproverOverlap?: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemoField {
  id: string;
  name: string;
  label: string;
  type: MemoFieldType;
  required: boolean;
  options?: string[];
  placeholder?: string;
  fieldConfig?: unknown;
  /** Per-section typography override. Empty = inherit template typography. */
  typography?: MemoTypography;
}

export interface CompanyHeaderConfig {
  logoUrl: string;
  companyName: string;
  companyNameTh?: string;
  memorandumTitle?: string;
  addressLines: string[];
  memoNoLabel?: string;
  refNoLabel?: string;
  quotationLabel?: string;
  jobNoLabel?: string;
  dateLabel?: string;
  /** 'letterhead' (default) = original Memo header; 'simple' = logo + centered title/subtitle. */
  headerStyle?: 'letterhead' | 'simple';
  documentTitle?: string;
  documentSubtitle?: string;
}

export interface CheckboxGroupConfig {
  options: string[];
  columns?: number;
}

export interface DropdownSelectConfig {
  options: string[];
  placeholder?: string;
}

export interface MemoTypeConfig {
  options: { value: string; label: string }[];
  affectedFields?: {
    fieldName: string;
    requiredByType?: string[];
    approvalColumnsByType?: Record<string, { title: string; subtitle?: string }[]>;
  }[];
}

export interface FormRowConfig {
  fields: {
    name: string;
    label: string;
    type: string;
    placeholder?: string;
    description?: string;
    width?: 'full' | 'half';
    requiredByType?: string[];
    options?: string[];
    inputType?: 'text' | 'dropdown';
    required?: boolean;
    /** Where the field is shown in the rendered document. Defaults to 'fields'. */
    placement?: 'fields' | 'content' | 'approval';
    /** Prefill this date field with today's date when creating a memo. */
    prefillToday?: boolean;
  }[];
}

export interface BodyTextConfig {
  defaultValue?: string;
  lines?: number;
  placeholder?: string;
  /** When true, the requester cannot edit this text (admin still can in Settings). */
  readonly?: boolean;
}

export interface ApprovalGridConfig {
  columns: {
    title: string;
    subtitle?: string;
  }[];
  dynamicByType?: {
    memoType: string;
    columns: { title: string; subtitle?: string }[];
  }[];
  showTime?: boolean;
}

export interface MemoAttachment {
  /** Google Drive file id */
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
  uploadedAt?: string;
  uploadedBy?: string;
  /** Drive folder the file was stored in */
  folderId?: string;
  webViewLink?: string;
}

export interface AttachmentSectionConfig {
  maxFiles?: number;
  maxSizeMB?: number;
  required?: boolean;
  /** Show the attachment list in printed/PDF documents */
  showInDocument?: boolean;
  helperText?: string;
}

export interface DriveFolderMapping {
  id: string;
  department: string;
  name: string;
  driveFolderId: string;
  createdAt?: Date;
}

export interface DriveAttachmentSettings {
  enabled?: boolean;
  maxFiles?: number;
  maxSizeMB?: number;
}

/**
 * Google Drive connection details saved from Settings → ไฟล์แนบ / Drive.
 * When `enabled` is not false these values take priority over environment
 * variables, so the connection can be changed without editing code or .env.
 */
export interface DriveConnectionSettings {
  enabled?: boolean;
  /** Service account email (`client_email`). */
  serviceAccountEmail?: string;
  /** Private key, or the full service-account JSON pasted as-is. */
  privateKey?: string;
  projectId?: string;
  /** Root folder / Shared Drive id that stores memo attachments. */
  rootFolderId?: string;
  /** Shared Drive id (optional, when rootFolderId is a folder inside it). */
  sharedDriveId?: string;
}

/** Which action buttons are visible in the memo list (My Memo / pending). */
export interface MemoListButtonSettings {
  edit?: boolean;
  print?: boolean;
  duplicate?: boolean;
  sendEmail?: boolean;
  delete?: boolean;
  selectMode?: boolean;
  approve?: boolean;
  reject?: boolean;
}

export interface MemoCondition {
  id: string;
  name: string;
  description?: string;
  matchType: 'job_description' | 'department' | 'customer' | 'supplier';
  matchValue: string;
  approvalRoute: ApprovalRoute[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApprovalRoute {
  level: number;
  approvalLevel: string;
  required: boolean;
}

export interface Memo {
  id: string;
  memoNumber: string;
  templateId: string;
  templateName: string;
  status: 'new' | 'waiting' | 'approved' | 'rejected' | 'cancel' | 'draft';
  title: string;
  formData: Record<string, unknown>;
  ownerId: string;
  ownerName: string;
  department?: string;
  approvalRoute: ApprovalRoute[];
  currentApprovalIndex: number;
  currentApprovalLevel?: string | null;
  approvals: Approval[];
  deadlineAt: Date;
  createdAt: Date;
  updatedAt: Date;
  waitingAt?: Date | null;
  closedAt?: Date | null;
  rejectionComment?: string;
  /** True when an admin extended the deadline; the cron must keep deadlineAt as-is. */
  deadlineOverride?: boolean;
  extendedDays?: number;
  reopenedAt?: Date;
  reopenedBy?: string;
}

export interface Approval {
  level: number;
  approvalLevel: string;
  approverId: string;
  approverName: string;
  action: 'approve' | 'reject';
  comment?: string;
  /** How the action was performed (web dashboard or email link). */
  channel?: 'web' | 'email';
  actedAt: Date;
}

export interface SheetImportConfig {
  sheetId: string;
  gid: string;
  columnRange: string;
}

export type MasterListField = 'position' | 'department' | 'clientSpecific' | 'vendorSpecific' | 'dfInternalAffairs';

export interface UserManualSettings {
  approverManual: string;
  creatorManual: string;
  updatedAt?: Date;
  updatedBy?: string;
}

export interface Announcement {
  title: string;
  content: string;
  /** Date shown to users (YYYY-MM-DD). */
  date?: string;
  enabled: boolean;
}

export interface DepartmentHeadRule {
  id: string;
  /** Department value from departmentOptions */
  department: string;
  /** Label shown on the checkbox (defaults to department) */
  label?: string;
  /** Users added automatically as checkers when selected */
  userIds: string[];
  enabled: boolean;
}

export interface GlobalSettings {
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    password: string;
    fromEmail: string;
    fromName: string;
    encryption?: string;
  };
  emailFormat?: {
    subject: string;
    body: string;
    preview?: string;
    ownerSubject?: string;
    ownerBody?: string;
    approverSubject?: string;
    approverBody?: string;
    ccSubject?: string;
    ccBody?: string;
    urgentInitialSubjectPrefix?: string;
    urgentInitialFooter?: string;
    urgentOwnerSubjectPrefix?: string;
    urgentOwnerFooter?: string;
    urgentApproverSubjectPrefix?: string;
    urgentApproverFooter?: string;
    urgentCcSubjectPrefix?: string;
    urgentCcFooter?: string;
  };
  deadlineDays: number;
  positionOptions: string[];
  departmentOptions: string[];
  clientSpecificOptions?: string[];
  vendorSpecificOptions?: string[];
  dfInternalAffairsOptions?: string[];
  sheetImportConfigs?: Partial<Record<MasterListField | 'users', SheetImportConfig>>;
  userManual?: UserManualSettings;
  driveFolders?: DriveFolderMapping[];
  driveAttachment?: DriveAttachmentSettings;
  driveConfig?: DriveConnectionSettings;
  memoListButtons?: MemoListButtonSettings;
  /** Auto "department head" checker options shown in the memo form. */
  departmentHeads?: DepartmentHeadRule[];
  announcement?: Announcement;
  updatedAt?: Date;
  updatedBy?: string;
}

export interface EventLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
}

export interface Syslog {
  id: string;
  level: 'info' | 'warning' | 'error';
  category: 'auth' | 'api' | 'firebase' | 'system';
  message: string;
  userId?: string;
  userName?: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'new_memo' | 'approved' | 'rejected' | 'cancel';
  memoId?: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
}
