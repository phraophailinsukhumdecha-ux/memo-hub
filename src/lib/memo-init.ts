import type { MemoTemplate, User } from '@/types';
import { formatActionDate, formatActionTime } from '@/lib/datetime';

/**
 * Resolve the value for a locked "auto" form field from the signed-in user.
 * Returns null when the type is not an auto field.
 */
export function getAutoFieldValue(type: string, user: User | null | undefined): string | null {
  if (!user) return null;
  switch (type) {
    case 'auto_from':
      return user.displayName || '';
    case 'auto_dept':
      return user.department || '';
    case 'auto_position':
      return user.position || '';
    case 'auto_username':
      return user.username || '';
    default:
      return null;
  }
}

/**
 * Build the initial formData for a new memo from its template.
 * Used by both the user Home page and the admin Memo page so their defaults
 * stay in sync (dates, auto fields, body_text default value, approval grid).
 */
export function buildInitialMemoFormData(
  template: MemoTemplate,
  user: User | null | undefined
): Record<string, unknown> {
  const todayStr = formatActionDate();
  const timeStr = formatActionTime();
  const initialData: Record<string, unknown> = {};

  const gridConfig = template.fields.find((f) => f.type === 'approval_grid');
  const gridCfg = (gridConfig?.fieldConfig || {}) as { columns?: { title: string }[] };
  const cols = gridCfg.columns || [];
  const colTitles = cols.map((c) => c.title || 'อนุมัติ');
  const gridValue: Record<
    string,
    { name?: string; userId?: string; signerTitle?: string; date?: string; time?: string; colTitle?: string }
  > = {};
  let idx = 0;
  const today = { date: todayStr, time: timeStr };
  if (user) {
    gridValue[`col_${idx}`] = {
      ...today,
      name: user.displayName,
      userId: user.id,
      signerTitle: user.position || '',
      colTitle: colTitles[idx] || 'ผู้ขออนุมัติ',
    };
    idx++;
  }
  for (let i = 1; i < cols.length; i++) {
    gridValue[`col_${idx}`] = {
      ...today,
      name: '',
      signerTitle: '',
      colTitle: colTitles[i] || 'อนุมัติ',
    };
    idx++;
  }

  for (const field of template.fields) {
    if (field.type === 'section_title' || field.type === 'company_header') continue;
    if (field.type === 'approval_grid') {
      initialData[field.id] = gridValue;
    } else if (field.type === 'form_row') {
      const cfg = (field.fieldConfig || {}) as {
        fields?: { name: string; type: string; prefillToday?: boolean }[];
      };
      const rowValue: Record<string, string> = {};
      for (const f of cfg.fields || []) {
        const auto = getAutoFieldValue(f.type, user);
        if (auto !== null) {
          rowValue[f.name] = auto;
        } else if (f.type === 'date' && (f.name === 'date' || f.prefillToday)) {
          // Request date defaults to the creation date but stays editable.
          rowValue[f.name] = todayStr;
        } else {
          rowValue[f.name] = '';
        }
      }
      initialData[field.id] = rowValue;
    } else if (field.type === 'checkbox_group' || field.type === 'attachment') {
      initialData[field.id] = [];
    } else if (field.type === 'memo_type') {
      initialData[field.id] = template.name;
    } else if (field.type === 'body_text') {
      initialData[field.id] = (field.fieldConfig as Record<string, unknown>)?.defaultValue || '';
    } else {
      initialData[field.id] = '';
    }
  }

  return initialData;
}
