import { Memo, MemoField, MemoTemplate, User, Group, MemoTypography, MemoAttachment, AttachmentSectionConfig } from '@/types';
import { getAttachmentDriveUrl } from '@/lib/attachment-links';
import { resolveLogoSrc } from '@/lib/logo';
import { resolveTypography, resolveFieldTypography, PRINT_LINE_HEIGHT } from '@/lib/typography';
import { orderApprovalAssignees } from '@/lib/approval-order';
import { buildDisplayGrid } from '@/lib/approval-flow';

type ResolvedTypography = Required<MemoTypography>;

const DEFAULT_LOGO_URL = '/logo-df.png';

function renderSectionTitle(field: MemoField): string {
  return `<div style="border-bottom:2px solid #000;padding:8px 0;text-align:center;margin-bottom:12px;">
    <h1 style="font-size:20px;font-weight:bold;margin:0;letter-spacing:2px;">${field.label || 'MEMO'}</h1>
  </div>`;
}

export interface MemoHeaderDetails {
  memoNumber?: string;
  refNo?: string;
  quotationNo?: string;
  jobNo?: string;
  date?: string;
}

// Mirrors CompanyHeader preview: logo + company name bar, then
// MEMORANDUM box (Thai company + address | MEMO NO / REF / Quotation / Job / DATE)
function renderCompanyHeader(field: MemoField, header?: MemoHeaderDetails, typo?: ResolvedTypography): string {
  const config = (field.fieldConfig || {}) as Record<string, unknown>;
  const logoUrl = resolveLogoSrc((config.logoUrl as string) || '');
  const companyName = (config.companyName as string) || 'Digital Factory Company Limited';
  const companyNameTh = (config.companyNameTh as string) || 'บริษัท ดิจิทัล แฟคตอรี่ จำกัด (สำนักงานใหญ่)';
  const addressLines = ((config.addressLines as string[]) || [
    'อาคารโอลิมเปียไทยทาวเวอร์ ชั้น 4 เลขที่ 444',
    'ถนนรัชดาภิเษก แขวงสามเสนนอก',
    'เขตห้วยขวาง กรุงเทพมหานคร 10310',
  ]);
  const memorandumTitle = (config.memorandumTitle as string) ?? 'MEMORANDUM';
  const memoNoLabel = (config.memoNoLabel as string) || 'MEMO NO.';
  const refNoLabel = (config.refNoLabel as string) || 'REF. NO. (if any)';
  const quotationLabel = (config.quotationLabel as string) || 'Quotation no.';
  const jobNoLabel = (config.jobNoLabel as string) || 'Job no.';
  const dateLabel = (config.dateLabel as string) || 'DATE';
  const h = header || {};
  const t = typo || resolveTypography(null);

  if ((config.headerStyle as string) === 'simple') {
    const title = (config.documentTitle as string) || '';
    const subtitle = (config.documentSubtitle as string) || '';
    return `<div style="margin-bottom:6px;${typo ? `font-family:${typo.fontFamily};` : ''}">
      <div style="margin-bottom:6px;"><img src="${logoUrl}" style="height:56px;width:auto;" /></div>
      ${title ? `<h1 style="text-align:center;font-size:${Math.max(t.baseFontSize + 4, 18)}px;font-weight:700;line-height:${t.lineHeight};margin:0;color:#0f172a;">${title}</h1>` : ''}
      ${subtitle ? `<p style="text-align:center;font-size:${Math.max(t.baseFontSize - 2, 12)}px;line-height:${t.lineHeight};white-space:pre-wrap;margin:2px 0 0;color:#0f172a;">${subtitle}</p>` : ''}
    </div>`;
  }

  return `<div style="margin-bottom:4px;${typo ? `font-family:${typo.fontFamily};` : ''}">
    <table class="memo-logo-table" style="width:100%;border-collapse:collapse;margin-bottom:16px;">
      <tr>
        <td style="vertical-align:middle;">
          <img src="${logoUrl}" style="height:56px;width:auto;" />
        </td>
        <td style="text-align:right;vertical-align:middle;">
          <p style="margin:0;font-size:30px;font-weight:600;color:#475569;letter-spacing:1px;">${companyName}</p>
        </td>
      </tr>
    </table>
    <table class="memo-header-box" style="width:100%;border-collapse:collapse;border:1px solid #0f172a;">
      <tr>
        <td class="memo-header-cell" style="width:50%;vertical-align:middle;border-right:1px solid #0f172a;padding:16px 12px;text-align:left;">
          ${memorandumTitle ? `<p style="margin:0 0 12px;font-size:18px;font-weight:700;letter-spacing:1px;color:#0f172a;">${memorandumTitle}</p>` : ''}
          <p style="margin:0;font-size:14px;line-height:${t.lineHeight};color:#0f172a;font-weight:600;">${companyNameTh}</p>
          ${addressLines.map(line => `<p style="margin:0;font-size:14px;line-height:${t.lineHeight};color:#0f172a;">${line}</p>`).join('')}
        </td>
        <td class="memo-header-cell" style="vertical-align:middle;padding:16px;text-align:left;">
           <table style="width:100%;border-collapse:collapse;font-size:14px;line-height:${t.lineHeight};">
            <tr><td class="memo-field-label" style="font-weight:700;color:#0f172a;padding:0 8px 0 0;white-space:nowrap;">${memoNoLabel} :</td><td style="font-weight:400;color:#0f172a;padding:0;">${h.memoNumber || '-'}</td></tr>
            <tr><td class="memo-field-label" style="font-weight:700;color:#0f172a;padding:0 8px 0 0;white-space:nowrap;">${refNoLabel} :</td><td style="font-weight:400;color:#0f172a;padding:0;">${h.refNo || '-'}</td></tr>
            <tr><td class="memo-field-label" style="font-weight:700;color:#0f172a;padding:0 8px 0 0;white-space:nowrap;">${quotationLabel} :</td><td style="font-weight:400;color:#0f172a;padding:0;">${h.quotationNo || '-'}</td></tr>
            <tr><td class="memo-field-label" style="font-weight:700;color:#0f172a;padding:0 8px 0 0;white-space:nowrap;">${jobNoLabel} :</td><td style="font-weight:400;color:#0f172a;padding:0;">${h.jobNo || '-'}</td></tr>
            <tr><td class="memo-field-label" style="font-weight:700;color:#0f172a;padding:0 8px 0 0;white-space:nowrap;">${dateLabel} :</td><td style="font-weight:400;color:#0f172a;padding:0;">${h.date || '-'}</td></tr>
          </table>
        </td>
      </tr>
    </table>
  </div>`;
}

function renderCheckboxGroup(field: MemoField, value: string[]): string {
  const config = (field.fieldConfig || {}) as Record<string, unknown>;
  const options = (config.options as string[]) || [];
  const selected = Array.isArray(value) ? value : [];

  const checkboxes = options.map(opt => {
    const checked = selected.includes(opt) ? '✓' : '☐';
    return `<span style="margin-right:16px;">${checked} ${opt}</span>`;
  });

  return `<div style="border:1px solid #000;padding:10px;margin-bottom:12px;">
    <table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="width:80px;font-weight:600;font-size:13px;vertical-align:top;">จุดประสงค์</td>
        <td style="font-size:13px;">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${checkboxes.slice(0, 3).map(cb => `<span>${cb}</span>`).join('')}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
            ${checkboxes.slice(3).map(cb => `<span>${cb}</span>`).join('')}
          </div>
        </td>
      </tr>
    </table>
  </div>`;
}

function renderDropdownSelect(field: MemoField, value: string): string {
  const config = (field.fieldConfig || {}) as Record<string, unknown>;
  const options = (config.options as string[]) || [];
  const selectedValue = typeof value === 'string' ? value : '';

  const optionsList = options.map(opt => {
    const selected = opt === selectedValue ? '✓ ' : '';
    return `<span style="margin-right:16px;">${selected}${opt}</span>`;
  }).join('');

  return `<div style="padding:10px 0;margin-bottom:12px;">
    <table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="width:80px;font-weight:600;font-size:13px;vertical-align:top;">${field.label}</td>
        <td style="font-size:13px;">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${optionsList}
          </div>
        </td>
      </tr>
    </table>
  </div>`;
}

function renderMemoType(field: MemoField, value: string): string {
  const config = (field.fieldConfig || {}) as Record<string, unknown>;
  const options = (config.options as { value: string; label: string }[]) || [];
  const selectedValue = typeof value === 'string' ? value : '';
  const selectedOption = options.find(o => o.value === selectedValue);

  return `<div style="padding:10px 0;margin-bottom:12px;">
    <table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="width:120px;font-weight:600;font-size:13px;">${field.label}</td>
        <td style="font-size:13px;">${selectedOption?.label || selectedValue || '-'}</td>
      </tr>
    </table>
  </div>`;
}

// Mirrors readonly FormRow preview: plain "{label} : {value}" lines,
// excluding fields already shown in the MEMORANDUM header box.
function renderFormRow(field: MemoField, value: Record<string, string>, users?: User[], typo?: ResolvedTypography): string {
  const config = (field.fieldConfig || {}) as Record<string, unknown>;
  const fields = (config.fields as { name: string; label: string; type: string }[]) || [];
  const data = (typeof value === 'object' && value !== null) ? value : {};
  const t = typo || resolveTypography(null);

  const headerFieldNames = ['RefNo', 'refNo', 'quotationNo', 'jobNo', 'date'];
  const bodyFields = fields.filter(
    (f) =>
      !headerFieldNames.includes(f.name) &&
      (f as { placement?: string }).placement !== 'content' &&
      (f as { placement?: string }).placement !== 'approval'
  );
  void bodyFields;

  const resolveUserName = (uid: string) => {
    if (!uid) return '-';
    if (!users) return uid;
    const user = users.find((u) => u.id === uid);
    return user?.displayName || uid;
  };

  const resolveValue = (f: { name: string; type: string }, raw: unknown) => {
    const fieldType = f.type as string;
    if (fieldType === 'user_dropdown') return resolveUserName(raw as string);
    if (fieldType === 'user_multiselect') {
      const ids = Array.isArray(raw) ? (raw as string[]) : [];
      return ids.length > 0 ? ids.map((id) => resolveUserName(id)).join(', ') : '-';
    }
    const str = (raw as string) || '';
    return str || '-';
  };

  // Bordered table layout matching preview.
  // Fields with width==='full' span the whole row; others pair sequentially.
  type RowField = { name: string; label: string; type: string; width?: string; placement?: string };
  const typedFields = fields as RowField[];
  const rows: { full?: RowField; left?: RowField; right?: RowField | null }[] = [];
  let pending: RowField | null = null;
  for (const f of typedFields.filter(
    (x) => !headerFieldNames.includes(x.name) && x.placement !== 'content' && x.placement !== 'approval'
  )) {
    if (f.width === 'full') {
      if (pending) {
        rows.push({ left: pending, right: null });
        pending = null;
      }
      rows.push({ full: f });
    } else if (!pending) {
      pending = f;
    } else {
      rows.push({ left: pending, right: f });
      pending = null;
    }
  }
  if (pending) rows.push({ left: pending, right: null });

  const labelSize = Math.round(t.baseFontSize * 0.88);
  const renderCell = (f: RowField) => {
    const displayVal = resolveValue(f, data[f.name]);
    return `<span class="memo-field-label" style="font-weight:${t.boldLabels ? 600 : 400};font-size:${labelSize}px;">${f.label}</span><span style="font-weight:${t.boldBody ? 700 : 400};font-size:${t.baseFontSize}px;white-space:pre-wrap;"> : ${displayVal}</span>`;
  };

  const bodyHtml = rows.map((row) => {
    if (row.full) {
      return `<div style="padding:2px 0;font-size:${t.baseFontSize}px;line-height:${t.lineHeight};color:#0f172a;font-family:${t.fontFamily};">${renderCell(row.full)}</div>`;
    }
    return `<div style="display:flex;">
      <div style="width:50%;padding:2px 0;font-size:${t.baseFontSize}px;line-height:${t.lineHeight};color:#0f172a;font-family:${t.fontFamily};">${renderCell(row.left!)}</div>
      <div style="width:50%;padding:2px 0;font-size:${t.baseFontSize}px;line-height:${t.lineHeight};color:#0f172a;font-family:${t.fontFamily};">${row.right ? renderCell(row.right) : ''}</div>
    </div>`;
  }).join('');

  return `<div style="border:1px solid #0f172a;padding:8px 12px;margin-bottom:8px;">${bodyHtml}</div>`;
}

// Fields configured with placement 'content' are rendered before the fixed
// body text inside the same bordered box.
function renderContentFields(
  fields: { name: string; label: string; type: string; placement?: string }[],
  data: Record<string, unknown>,
  users?: User[],
  typo?: ResolvedTypography
): string {
  const contentFields = fields.filter((f) => f.placement === 'content');
  if (contentFields.length === 0) return '';
  const t = typo || resolveTypography(null);
  const labelSize = Math.round(t.baseFontSize * 0.88);
  const resolveUserName = (uid: string) => {
    if (!uid) return '-';
    if (!users) return uid;
    const user = users.find((u) => u.id === uid);
    return user?.displayName || uid;
  };
  const resolveValue = (f: { name: string; type: string }, raw: unknown) => {
    if (f.type === 'user_dropdown') return resolveUserName(raw as string);
    if (f.type === 'user_multiselect') {
      const ids = Array.isArray(raw) ? (raw as string[]) : [];
      return ids.length > 0 ? ids.map((id) => resolveUserName(id)).join(', ') : '-';
    }
    const str = typeof raw === 'string' ? raw : raw == null ? '' : String(raw);
    return str || '-';
  };
  return contentFields
    .map((f) => {
      const displayVal = resolveValue(f, data[f.name]);
      return `<div style="padding:2px 0;font-size:${t.baseFontSize}px;line-height:${t.lineHeight};color:#0f172a;font-family:${t.fontFamily};">
        <span class="memo-field-label" style="font-weight:${t.boldLabels ? 600 : 400};font-size:${labelSize}px;">${f.label}</span><span style="font-weight:${t.boldBody ? 700 : 400};font-size:${t.baseFontSize}px;white-space:pre-wrap;"> : ${displayVal}</span>
      </div>`;
    })
    .join('');
}

// Mirrors readonly BodyText preview: bordered box, content or ruled lines
function renderBodyTextInner(field: MemoField, value: string | undefined, typo?: ResolvedTypography): string {
  const config = (field.fieldConfig || {}) as Record<string, unknown>;
  const lines = (config.lines as number) || 12;
  const content = value || '';
  const t = typo || resolveTypography(null);

  if (content) {
    return `<div style="padding:0;margin-bottom:0;font-family:${t.fontFamily};"><p style="font-size:${t.baseFontSize}px;line-height:${t.lineHeight};text-align:${t.textAlign};font-weight:${t.boldBody ? 700 : 400};color:#0f172a;white-space:pre-wrap;margin:0;">${content}</p></div>`;
  }

  const ruled = Array.from({ length: lines }).map(() =>
    '<div style="border-bottom:1px solid #cbd5e1;height:28px;"></div>'
  ).join('');
  return `<div style="padding:0;margin-bottom:0;">${ruled}</div>`;
}

function renderApprovalGrid(field: MemoField, value: Record<string, { name?: string; signed?: boolean; date?: string; time?: string; signerTitle?: string; colTitle?: string; action?: string }> | undefined, memoType?: string, globalMemoTypeColumns?: { memoType: string; columns: { title: string; subtitle?: string }[] }[], ownerUser?: User | null, users?: User[], groups?: Group[], attnToUserIds?: string[], typo?: ResolvedTypography, auditorUserIds?: string[]): string {
  const config = (field.fieldConfig || {}) as Record<string, unknown>;
  const configColumns = (config.columns as { title: string; subtitle?: string }[]) || [];
  const showTime = config.showTime as boolean;
  const data = (typeof value === 'object' && value !== null) ? value : {};

  const colKeys = Object.keys(data)
    .filter((k) => k.startsWith('col_'))
    .sort((a, b) => {
      const ai = parseInt(a.split('_')[1]);
      const bi = parseInt(b.split('_')[1]);
      return ai - bi;
    });

  const hasDynamicUsers = Boolean(
    (auditorUserIds && auditorUserIds.length > 0) || (attnToUserIds && attnToUserIds.length > 0)
  );

  let effectiveColKeys = colKeys;
  if (effectiveColKeys.length === 0 && hasDynamicUsers) {
    const totalNeeded = (ownerUser ? 1 : 0) + (auditorUserIds?.length || 0) + (attnToUserIds?.length || 0);
    effectiveColKeys = Array.from({ length: totalNeeded }, (_, idx) => `col_${idx}`);
  }

  const totalColumns = hasDynamicUsers
    ? effectiveColKeys.length
    : Math.max(effectiveColKeys.length, configColumns.length);
  const maxPerRow = totalColumns === 4 ? 2 : 3;

  // Same ordered assignment as the on-screen approval grid: checkers first,
  // then approvers, with the pinned people moved to the end of their group.
  // Each slot also carries the stored signature data (action/date/time) of the
  // column that belongs to that person, so the "อนุมัติ" stamp stays with them.
  const orderedCheckers = users
    ? (auditorUserIds || [])
        .map((id) => users.find((u) => u.id === id))
        .filter((u): u is User => Boolean(u))
    : [];
  const orderedApprovers = users
    ? (attnToUserIds || [])
        .map((id) => users.find((u) => u.id === id))
        .filter((u): u is User => Boolean(u))
    : [];
  const ordered = orderApprovalAssignees(orderedCheckers, orderedApprovers);
  const displayColumns = buildDisplayGrid(data, ordered.checkers, ordered.approvers, {
    includeOwnerSlot: Boolean(ownerUser),
  });
  const checkerCount = ordered.checkers.length;

  function renderCol(colKey: string, i: number): string {
    const colData = displayColumns[i]?.data || data[colKey] || {};
    const isFirst = i === 0;
    const assignedRole: 'auditor' | 'approver' | undefined = isFirst
      ? undefined
      : i <= checkerCount
        ? 'auditor'
        : 'approver';

    // Resolve non-first columns from Auditor / ATTN TO, mirroring readonly ApprovalGrid preview
    let resolvedName = colData.name || '';
    let resolvedTitle = colData.signerTitle || '';
    if (!isFirst && !resolvedName) {
      const assigned = [...ordered.checkers, ...ordered.approvers][i - 1];
      if (assigned) {
        resolvedName = assigned.displayName || '';
        resolvedTitle = resolvedTitle || assigned.position || '';
      }
    }

    let colTitle = colData.colTitle;
    if (colTitle === 'Checked by') colTitle = 'ผู้ตรวจสอบ';
    if (colTitle === 'อนุมัติ') colTitle = 'ผู้อนุมัติ';
    if (!colTitle) {
      if (isFirst) {
        colTitle = 'ผู้ขออนุมัติ';
      } else if (assignedRole === 'auditor') {
        colTitle = 'ผู้ตรวจสอบ';
      } else if (assignedRole === 'approver') {
        colTitle = 'ผู้อนุมัติ';
      } else {
        const cfgTitle = configColumns[i]?.title;
        colTitle = cfgTitle === 'Checked by' ? 'ผู้ตรวจสอบ' : cfgTitle === 'อนุมัติ' ? 'ผู้อนุมัติ' : cfgTitle || 'ผู้อนุมัติ';
      }
    }

  const displayName = isFirst
    ? (ownerUser?.displayName || colData.name || '')
    : resolvedName;
  const displayTitle = isFirst
    ? (ownerUser?.position || colData.signerTitle || '')
    : resolvedTitle;

    const t = typo || resolveTypography(null);
    const stampHtml = (!isFirst && colData.action === 'approve')
      ? `<div style="position:absolute;top:8px;right:8px;padding:2px 8px;border:2px solid #16a34a;border-radius:6px;background:#f0fdf4;"><span style="font-weight:800;color:#16a34a;font-size:12px;">✓ อนุมัติ</span></div>`
      : (!isFirst && colData.action === 'reject')
      ? `<div style="position:absolute;top:8px;right:8px;padding:2px 8px;border:2px solid #dc2626;border-radius:6px;background:#fef2f2;"><span style="font-weight:800;color:#dc2626;font-size:12px;">✗ ไม่อนุมัติ</span></div>`
      : '';
    return `<td style="width:${100/maxPerRow}%;padding:8px 12px;border:1px solid #000;vertical-align:top;position:relative;">
      ${stampHtml}
      <div style="text-align:center;margin-bottom:8px;">
        <p style="font-weight:600;font-size:14px;margin:0;">${colTitle}</p>
      </div>
      <div style="font-size:14px;line-height:${t.lineHeight};">
        <p style="margin:2px 0;">ลงชื่อ <span style="border-bottom:1px dashed #999;padding-bottom:1px;">${displayName ? `( ${displayName} )` : '(  )'}</span></p>
        <p style="margin:2px 0;">ตำแหน่ง <span style="border-bottom:1px dashed #999;padding-bottom:1px;">${displayTitle}</span></p>
        <p style="margin:2px 0;">วันที่ <span style="border-bottom:1px dashed #999;padding-bottom:1px;">${colData.date || ''}</span>${showTime ? ` &nbsp;เวลา <span style="border-bottom:1px dashed #999;padding-bottom:1px;">${colData.time || ''}</span>` : ''}</p>
      </div>
    </td>`;
  }

  const rows: string[][] = [];
  for (let i = 0; i < effectiveColKeys.length; i += maxPerRow) {
    const rowKeys = effectiveColKeys.slice(i, i + maxPerRow);
    rows.push(rowKeys.map((key, j) => renderCol(key, i + j)));
  }

  const tableHtml = rows.map((rowCols) => `<tr>${rowCols.join('')}</tr>`).join('');

  return `<table style="width:100%;border-collapse:collapse;margin-bottom:0;page-break-inside:avoid;break-inside:avoid;${typo ? `font-family:${typo.fontFamily};` : ''}">
    ${tableHtml}
  </table>`;
}

function formatAttachmentSize(bytes: number): string {
  if (!bytes || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeAttachmentText(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Remarks left by approvers/rejecters, rendered at the bottom of the memo
 * document (web view, print and PDF).
 */
function renderMemoRemarks(memo: Memo, typo: ResolvedTypography): string {
  const approvals = Array.isArray(memo.approvals) ? memo.approvals : [];
  // These are placeholders written by the email action flow, not real remarks.
  const autoComments = new Set(['อนุมัติผ่านอีเมล', 'ปฏิเสธผ่านอีเมล', 'ดำเนินการผ่านอีเมล']);

  const items: Array<{ action: 'approve' | 'reject'; name: string; comment: string; channel?: 'web' | 'email' }> = [];
  for (const approval of approvals) {
    const comment = (approval.comment || '').trim();
    if (!comment || autoComments.has(comment)) continue;
    items.push({
      action: approval.action,
      name: approval.approverName || '-',
      comment,
      channel: approval.channel,
    });
  }

  const rejection = (memo.rejectionComment || '').trim();
  if (rejection && !autoComments.has(rejection) && !items.some((item) => item.action === 'reject' && item.comment === rejection)) {
    const rejecter = approvals.find((approval) => approval.action === 'reject');
    items.push({
      action: 'reject',
      name: rejecter?.approverName || '-',
      comment: rejection,
      channel: rejecter?.channel,
    });
  }

  if (items.length === 0) return '';

  const rows = items
    .map((item) => {
      const color = item.action === 'approve' ? '#15803d' : '#b91c1c';
      const label = item.action === 'approve' ? 'อนุมัติโดย' : 'ปฏิเสธโดย';
      const channel = item.channel === 'email' ? ' (ผ่านอีเมล)' : item.channel === 'web' ? ' (ผ่านระบบ)' : '';
      return `<li style="margin:2px 0;font-size:11px;line-height:1.45;color:#1e293b;"><span style="color:${color};font-weight:600;">${label}:</span> ${escapeAttachmentText(item.name)}${channel ? `<span style="color:#64748b;">${channel}</span>` : ''} — ${escapeAttachmentText(item.comment)}</li>`;
    })
    .join('');

  return `<div class="memo-remarks" style="border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;padding:5px 8px;margin-bottom:6px;page-break-inside:avoid;break-inside:avoid;${typo ? `font-family:${typo.fontFamily};` : ''}">
    <p style="margin:0 0 2px;font-size:11px;font-weight:700;color:#0f172a;">หมายเหตุ</p>
    <ul style="margin:0;padding-left:16px;">${rows}</ul>
  </div>`;
}

function renderAttachmentList(field: MemoField, value: unknown, typo?: MemoTypography): string {
  const config = (field.fieldConfig || {}) as AttachmentSectionConfig;
  if (config.showInDocument === false) return '';
  const files = (Array.isArray(value) ? value : []).filter(
    (item): item is MemoAttachment =>
      Boolean(item) && typeof item === 'object' && typeof (item as MemoAttachment).fileId === 'string'
  );
  if (files.length === 0) return '';

  const items = files
    .map((file) => {
      const size = formatAttachmentSize(file.size);
      return `<li style="margin:2px 0;max-width:100%;overflow-wrap:anywhere;word-break:break-word;"><a href="${escapeAttachmentText(getAttachmentDriveUrl(file))}" target="_blank" rel="noreferrer" style="color:#1d4ed8;text-decoration:underline;overflow-wrap:anywhere;word-break:break-word;">${escapeAttachmentText(file.name)}</a>${size ? ` <span style="color:#64748b;font-size:10px;">(${size})</span>` : ''}</li>`;
    })
    .join('');

  return `<div style="margin-bottom:8px;max-width:100%;page-break-inside:avoid;break-inside:avoid;overflow-wrap:anywhere;word-break:break-word;${typo ? `font-family:${typo.fontFamily};` : ''}">
    <p style="font-size:12px;font-weight:600;margin:0 0 3px;">ไฟล์แนบ (${files.length})</p>
    <ul style="margin:0;padding-left:18px;font-size:11px;max-width:100%;">${items}</ul>
  </div>`;
}

function renderSection(field: MemoField, value: unknown, memoType?: string, globalMemoTypeColumns?: { memoType: string; columns: { title: string; subtitle?: string }[] }[], ownerUser?: User | null, users?: User[], groups?: Group[], attnToUserIds?: string[], header?: MemoHeaderDetails, templateTypo?: MemoTypography, auditorUserIds?: string[]): string {
  // Effective typography: per-section override wins per-key, else template default
  const typo = resolveFieldTypography(templateTypo, field.typography);
  switch (field.type) {
    case 'section_title':
      return renderSectionTitle(field);
    case 'company_header':
      return renderCompanyHeader(field, header, typo);
    case 'checkbox_group':
      return renderCheckboxGroup(field, (value as string[]) || []);
    case 'dropdown_select':
      return renderDropdownSelect(field, (value as string) || '');
    case 'memo_type':
      return renderMemoType(field, (value as string) || '');
    case 'form_row':
      return renderFormRow(field, (value as Record<string, string>) || {}, users, typo);
    case 'body_text':
      return renderBodyTextInner(field, value as string | undefined, typo);
    case 'approval_grid':
      return renderApprovalGrid(field, (value as Record<string, { name?: string; signed?: boolean; date?: string; time?: string; signerTitle?: string; colTitle?: string; action?: string }>) || {}, memoType, globalMemoTypeColumns, ownerUser, users, groups, attnToUserIds, typo, auditorUserIds);
    case 'attachment':
      return renderAttachmentList(field, value, typo);
    default:
      return '';
  }
}

export function buildMemoHtml(memo: Memo, template?: MemoTemplate | null, globalMemoTypeColumns?: { memoType: string; columns: { title: string; subtitle?: string }[] }[], ownerUser?: User | null, users?: User[], groups?: Group[], options?: { lineHeight?: number; fontSize?: number; hideAttachments?: boolean; expandContent?: boolean }): string {
  const expandContent = Boolean(options?.expandContent);
  const isApproved = memo.status === 'approved';
  const templateTypo = template?.typography;
  const effectiveTemplateTypo: MemoTypography | undefined = options?.lineHeight
    ? { ...(templateTypo || {}), lineHeight: options.lineHeight }
    : templateTypo;
  const typo = resolveTypography(effectiveTemplateTypo);

  let headerSectionsHtml = '';
  let bodyHtml = '';
  let contentFieldsHtml = '';
  let approvalGridHtml = '';
  let attachmentsHtml = '';

  if (template && template.fields && template.fields.length > 0) {
    const memoTypeField = template.fields.find(f => f.type === 'memo_type');
    const memoType = memoTypeField ? ((memo.formData as Record<string, unknown>)?.[memoTypeField.id] as string) : undefined;

    const headerParts: string[] = [];
    let bodyBuffer: string[] = [];

    const flushBody = () => {
      if (bodyBuffer.length > 0) {
        bodyHtml = bodyBuffer.join('');
        bodyBuffer = [];
      }
    };

    // Same filter as creation preview in memo-document-form.tsx:
    // skip memo_type, section_title, checkbox_group, and legacy จุดประสงค์ dropdown
    const visibleFields = template.fields.filter(
      (f) =>
        f.type !== 'memo_type' &&
        f.type !== 'checkbox_group' &&
        !(f.type === 'dropdown_select' && f.label === 'จุดประสงค์')
    );

    // Extract ATTN TO / Auditor from form_row for approval grid name resolution (mirrors SectionRenderer)
    const formDataObj = (memo.formData as Record<string, unknown>) || {};
    const formRowData = Object.values(formDataObj).find((v) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const obj = v as Record<string, unknown>;
        return (
          obj.subject !== undefined ||
          obj.attnTo !== undefined ||
          obj.auditor !== undefined ||
          obj.quotationNo !== undefined ||
          obj.date !== undefined ||
          obj.from !== undefined
        );
      }
      return false;
    }) as Record<string, unknown> | undefined;
    const rawAttnTo = formRowData?.attnTo;
    const attnToUserIds: string[] = Array.isArray(rawAttnTo) ? rawAttnTo as string[] : (rawAttnTo ? [rawAttnTo as string] : []);
    const rawAuditor = formRowData?.auditor;
    const auditorUserIds: string[] = Array.isArray(rawAuditor) ? rawAuditor as string[] : (rawAuditor ? [rawAuditor as string] : []);

    // Header box details (mirrors SectionRenderer company_header props).
    // memoNumber falls back to the saved memo number for memos created
    // before it was stored in formData.
    const header: MemoHeaderDetails = {
      memoNumber: ((formDataObj.memoNumber as string) || (memo as unknown as Record<string, unknown>).memoNumber as string) || '',
      refNo: ((formRowData?.RefNo as string) || (formRowData?.refNo as string)) || '',
      quotationNo: (formRowData?.quotationNo as string) || '',
      jobNo: (formRowData?.jobNo as string) || '',
      date: (formRowData?.date as string) || '',
    };

    for (const field of visibleFields) {
      const value = (memo.formData as Record<string, unknown>)?.[field.id];
      if (field.type === 'approval_grid') {
        approvalGridHtml = renderSection(field, value, memoType, globalMemoTypeColumns, ownerUser, users, groups, attnToUserIds, header, effectiveTemplateTypo, auditorUserIds);
      } else if (field.type === 'body_text') {
        bodyBuffer.push(renderSection(field, value, memoType, globalMemoTypeColumns, ownerUser, users, groups, attnToUserIds, header, effectiveTemplateTypo, auditorUserIds));
      } else if (field.type === 'attachment') {
        // Attachments are rendered as a bullet list below the memo body.
        // The printed document can omit them (they stay visible in the app/email).
        if (!options?.hideAttachments) {
          attachmentsHtml += renderSection(field, value, memoType, globalMemoTypeColumns, ownerUser, users, groups, attnToUserIds, header, effectiveTemplateTypo, auditorUserIds);
        }
      } else {
        flushBody();
        if (field.type === 'form_row') {
          const rowCfg = (field.fieldConfig || {}) as {
            fields?: { name: string; label: string; type: string; placement?: string }[];
          };
          const rowValue = (formDataObj[field.id] as Record<string, unknown>) || {};
          contentFieldsHtml += renderContentFields(rowCfg.fields || [], rowValue, users, typo);
        }
        headerParts.push(renderSection(field, value, memoType, globalMemoTypeColumns, ownerUser, users, groups, attnToUserIds, header, effectiveTemplateTypo, auditorUserIds));
      }
    }
    flushBody();

    headerSectionsHtml = headerParts.join('');
  } else {
    const formDataRows = Object.entries(memo.formData)
      .map(([key, value]) => `<tr><td style="padding:6px 12px;border:1px solid #e2e8f0;font-weight:600;width:180px;color:#334155;">${key}</td><td style="padding:6px 12px;border:1px solid #e2e8f0;color:#0f172a;">${value ?? '-'}</td></tr>`)
      .join('');

    if (formDataRows) {
      headerSectionsHtml = `<div style="margin-bottom:20px;">
        <h3 style="font-size:14px;font-weight:700;margin:0 0 8px;color:#1e293b;border-bottom:1px solid #e2e8f0;padding-bottom:4px;">รายละเอียด</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">${formDataRows}</table>
      </div>`;
    }
  }

  const stampPlacement = expandContent
    ? 'position:relative;align-self:flex-end;margin-top:10px;'
    : 'position:absolute;bottom:24px;right:24px;';

  const stampHtml = isApproved ? `
    <div style="${stampPlacement}width:150px;height:150px;border:4px solid #16a34a;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-15deg);opacity:0.85;pointer-events:none;z-index:10;">
      <div style="font-size:16px;font-weight:800;color:#16a34a;letter-spacing:2px;">APPROVED</div>
      <div style="font-size:14px;color:#16a34a;margin-top:2px;">อนุมัติแล้ว</div>
      <div style="width:80%;height:1px;background:#16a34a;margin:6px 0;"></div>
    </div>
  ` : memo.status === 'rejected' ? `
    <div style="${stampPlacement}width:150px;height:150px;border:4px solid #dc2626;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-15deg);opacity:0.85;pointer-events:none;z-index:10;">
      <div style="font-size:16px;font-weight:800;color:#dc2626;letter-spacing:2px;">REJECTED</div>
      <div style="font-size:14px;color:#dc2626;margin-top:2px;">ถูกปฏิเสธ</div>
      <div style="width:80%;height:1px;background:#dc2626;margin:6px 0;"></div>
    </div>
  ` : '';

  const remarksHtml = renderMemoRemarks(memo, typo);

  const printFontCss = options?.fontSize
    ? `#memo-print-content, #memo-print-content * { font-size: ${options.fontSize}px !important; }
    #memo-print-content .memo-field-label { font-size: 10px !important; }
    #memo-print-content .memo-logo-table { margin-bottom: 6px !important; }
    #memo-print-content .memo-header-box,
    #memo-print-content .memo-header-box * { line-height: 1.25 !important; }
    #memo-print-content .memo-header-cell { padding: 6px 10px !important; }
    #memo-print-content .memo-remarks, #memo-print-content .memo-remarks * { font-size: 11px !important; }`
    : '';

  const memoFontCss = `.memo-font,.memo-font *{font-family:${typo.fontFamily} !important;}
    ${printFontCss}
    @page {
      size: A4 portrait;
      margin: 0;
    }
    @media print {
      html, body {
        width: 210mm !important;
        height: 297mm !important;
        max-height: 297mm !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #memo-print-content {
        box-sizing: border-box !important;
        width: 210mm !important;
        height: 297mm !important;
        max-height: 297mm !important;
        padding: 10mm 12mm 8mm 12mm !important;
        overflow: hidden !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
    }`;

  const pageStyle = expandContent
    ? 'box-sizing:border-box;width:210mm;height:auto;min-height:297mm;max-height:none;padding:10mm 12mm 8mm 12mm;color:#0f172a;position:relative;background:#fff;display:flex;flex-direction:column;justify-content:space-between;overflow:visible;'
    : 'box-sizing:border-box;width:210mm;height:297mm;max-height:297mm;padding:10mm 12mm 8mm 12mm;color:#0f172a;position:relative;background:#fff;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;';

  const bodyBoxStyle = expandContent
    ? 'flex:1;min-height:0;border:1px solid #0f172a;padding:10px 12px;margin-bottom:6px;box-sizing:border-box;overflow:visible;overflow-wrap:anywhere;'
    : 'flex:1;min-height:0;border:1px solid #0f172a;padding:10px 12px;margin-bottom:6px;box-sizing:border-box;overflow:hidden;';

  const bodyBoxContent = `${contentFieldsHtml ? `<div style="margin-bottom:48px;">${contentFieldsHtml}</div>` : ''}${bodyHtml}`;

  return `
    <style>${memoFontCss}</style>
    <div id="memo-print-content" class="memo-font" style="${pageStyle}">
      <div style="flex-shrink:0;">
        ${headerSectionsHtml}
      </div>
      <div style="${bodyBoxStyle}">
        ${bodyBoxContent}
      </div>
      ${attachmentsHtml ? `<div style="flex-shrink:0;margin-bottom:6px;page-break-inside:avoid;break-inside:avoid;">${attachmentsHtml}</div>` : ''}
      <div style="flex-shrink:0;margin-top:auto;page-break-inside:avoid;break-inside:avoid;page-break-after:avoid;break-after:avoid;">
        ${approvalGridHtml}
      </div>
      ${remarksHtml ? `<div style="flex-shrink:0;page-break-inside:avoid;break-inside:avoid;">${remarksHtml}</div>` : ''}
      ${stampHtml}
    </div>
  `;
}

export async function downloadMemoPdf(memo: Memo, template?: MemoTemplate | null, globalMemoTypeColumns?: { memoType: string; columns: { title: string; subtitle?: string }[] }[], ownerUser?: User | null, users?: User[], groups?: Group[]) {
  const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.width = '210mm';
  container.style.height = '297mm';
  container.style.overflow = 'hidden';
  container.style.background = '#fff';
  container.innerHTML = buildMemoHtml(memo, template, globalMemoTypeColumns, ownerUser, users, groups, { lineHeight: PRINT_LINE_HEIGHT, fontSize: 12, hideAttachments: true });
  document.body.appendChild(container);

  const element = container.querySelector('#memo-print-content') as HTMLElement;

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    width: element.offsetWidth || element.scrollWidth,
    height: element.offsetHeight || 1122,
  });

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF('p', 'mm', 'a4');
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight(); // Fixed A4 height: 297mm

  pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
  pdf.save(`Memo_${memo.id}.pdf`);

  document.body.removeChild(container);
}

export function printMemo(memo: Memo, template?: MemoTemplate | null, globalMemoTypeColumns?: { memoType: string; columns: { title: string; subtitle?: string }[] }[], ownerUser?: User | null, users?: User[], groups?: Group[]) {
  const printWindow = window.open('', `print_${memo.id || Date.now()}_${Math.random()}`);
  if (!printWindow) return;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Memo ${memo.memoNumber || memo.id || ''}</title>
      <style>
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        @page {
          size: A4 portrait;
          margin: 0;
        }
        html, body {
          width: 210mm;
          height: 297mm;
          max-height: 297mm;
          margin: 0 !important;
          padding: 0 !important;
          background: #fff;
          overflow: hidden !important;
        }
        @media print {
          html, body {
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
          }
          #memo-print-content {
            box-sizing: border-box !important;
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            padding: 10mm 12mm 8mm 12mm !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
            overflow: hidden !important;
          }
        }
      </style>
    </head>
    <body>
      ${buildMemoHtml(memo, template, globalMemoTypeColumns, ownerUser, users, groups, { lineHeight: PRINT_LINE_HEIGHT, fontSize: 12, hideAttachments: true })}
    </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();

  setTimeout(() => {
    printWindow.print();
  }, 600);
}
