import type { DepartmentHeadRule, User } from '@/types';

/** The value stored in `formData.__autoDeptHeads`. */
export interface DepartmentHeadSelection {
  ruleId: string;
  userIds: string[];
}

export function normalizeDepartmentHeadSelection(value: unknown): DepartmentHeadSelection[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      ruleId: typeof item.ruleId === 'string' ? item.ruleId : '',
      userIds: Array.isArray(item.userIds)
        ? item.userIds.filter((id): id is string => typeof id === 'string')
        : [],
    }))
    .filter((item) => item.ruleId);
}

/**
 * Users selected through the department-head checkboxes, in rule order.
 * Duplicates inside the result are not removed here — the form prevents them.
 */
export function resolveDepartmentHeadUsers(
  rules: DepartmentHeadRule[] | undefined,
  selection: DepartmentHeadSelection[] | undefined,
  users: User[]
): User[] {
  if (!rules || !selection) return [];
  const result: User[] = [];
  for (const rule of rules) {
    const selected = selection.find((item) => item.ruleId === rule.id);
    if (!selected) continue;
    for (const userId of rule.userIds) {
      if (!selected.userIds.includes(userId)) continue;
      const user = users.find((candidate) => candidate.id === userId);
      if (user) result.push(user);
    }
  }
  return result;
}

/** Flat list of user ids currently chosen via the department-head checkboxes. */
export function getSelectedDepartmentHeadUserIds(
  rules: DepartmentHeadRule[] | undefined,
  selection: DepartmentHeadSelection[] | undefined
): string[] {
  if (!rules || !selection) return [];
  const ids: string[] = [];
  for (const rule of rules) {
    const selected = selection.find((item) => item.ruleId === rule.id);
    if (!selected) continue;
    for (const userId of rule.userIds) {
      if (selected.userIds.includes(userId)) ids.push(userId);
    }
  }
  return ids;
}
