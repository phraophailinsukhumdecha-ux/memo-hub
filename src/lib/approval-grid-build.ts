import { formatActionDate, formatActionTime } from '@/lib/datetime';
import { orderApprovalAssignees } from '@/lib/approval-order';
import { normalizeDepartmentHeadSelection, resolveDepartmentHeadUsers } from '@/lib/department-heads';
import type { DepartmentHeadRule, MemoTemplate, User } from '@/types';

export interface ApprovalGridColumnValue {
  name?: string;
  userId?: string;
  signed?: boolean;
  action?: string;
  date?: string;
  time?: string;
  signerTitle?: string;
  colTitle?: string;
}

export interface BuildApprovalGridInput {
  formData: Record<string, unknown>;
  template: MemoTemplate;
  ownerUser: User | null;
  users: User[];
  departmentHeads?: DepartmentHeadRule[];
  existingGrid?: Record<string, ApprovalGridColumnValue>;
  today?: { date: string; time: string };
}

export interface BuildApprovalGridResult {
  grid: Record<string, ApprovalGridColumnValue>;
  checkers: User[];
  approvers: User[];
}

function toIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((id): id is string => typeof id === 'string');
  return typeof value === 'string' && value ? [value] : [];
}

/**
 * Build the approval grid for a memo form.
 *
 * Checkers = dropdown order first, then the selected department heads in rule
 * order. Approvers keep their existing ordering (Jirapol pinned last when
 * present). Used by both creation pages and the live preview so they always
 * show the same result.
 */
export function buildApprovalGridValue(input: BuildApprovalGridInput): BuildApprovalGridResult {
  const { formData, template, ownerUser, users, departmentHeads, existingGrid } = input;

  const formRowField = template.fields.find((field) => field.type === 'form_row');
  const formRowData = (formRowField ? formData[formRowField.id] : {}) as Record<string, unknown> | undefined;

  const auditorIds = toIds(formRowData?.auditor);
  const attnToIds = toIds(formRowData?.attnTo);

  const auditorUsers = auditorIds
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is User => Boolean(u));
  const approverUsers = attnToIds
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is User => Boolean(u));

  const autoHeadUsers = resolveDepartmentHeadUsers(
    departmentHeads,
    normalizeDepartmentHeadSelection(formData.__autoDeptHeads),
    users
  );

  // Template-level fixed checkers always come first, in their configured
  // order, and are de-duplicated against any manually selected checkers.
  const fixedCheckerUsers = (template.fixedCheckerIds || [])
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is User => Boolean(u));
  const fixedCheckerSet = new Set(fixedCheckerUsers.map((u) => u.id));
  const extraCheckers = [...auditorUsers, ...autoHeadUsers].filter((u) => !fixedCheckerSet.has(u.id));

  const ordered = orderApprovalAssignees(
    [...fixedCheckerUsers, ...extraCheckers],
    approverUsers,
    { pinCheckers: false }
  );

  const today = input.today || { date: formatActionDate(), time: formatActionTime() };
  const grid: Record<string, ApprovalGridColumnValue> = {};
  let index = 0;

  if (ownerUser) {
    grid[`col_${index}`] = {
      ...(existingGrid?.[`col_${index}`] || {}),
      ...today,
      name: ownerUser.displayName,
      userId: ownerUser.id,
      signerTitle: ownerUser.position || '',
      colTitle: 'ผู้ขออนุมัติ',
    };
    index++;
  }

  for (const user of ordered.checkers) {
    grid[`col_${index}`] = {
      ...(existingGrid?.[`col_${index}`] || {}),
      ...today,
      name: user.displayName,
      userId: user.id,
      signerTitle: user.position || '',
      colTitle: 'ผู้ตรวจสอบ',
    };
    index++;
  }

  for (const user of ordered.approvers) {
    grid[`col_${index}`] = {
      ...(existingGrid?.[`col_${index}`] || {}),
      ...today,
      name: user.displayName,
      userId: user.id,
      signerTitle: user.position || '',
      colTitle: 'ผู้อนุมัติ',
    };
    index++;
  }

  return { grid, checkers: ordered.checkers, approvers: ordered.approvers };
}
