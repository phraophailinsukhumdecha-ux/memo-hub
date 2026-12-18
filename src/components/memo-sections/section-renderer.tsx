'use client';

import React from 'react';
import { MemoField, CompanyHeaderConfig, CheckboxGroupConfig, DropdownSelectConfig, MemoTypeConfig, FormRowConfig, BodyTextConfig, ApprovalGridConfig, AttachmentSectionConfig, MemoAttachment, User, Group, MemoTypography } from '@/types';
import { resolveFieldTypography } from '@/lib/typography';
import { SectionTitle } from './section-title';
import { CompanyHeader } from './company-header';
import { CheckboxGroup } from './checkbox-group';
import { DropdownSelect } from './dropdown-select';
import { MemoType } from './memo-type';
import { FormRow } from './form-row';
import { BodyText } from './body-text';
import { ApprovalGrid } from './approval-grid';
import { AttachmentSection } from './attachment';

interface SectionRendererProps {
  field: MemoField;
  value?: unknown;
  formData?: Record<string, unknown>;
  onChange?: (value: unknown) => void;
  readonly?: boolean;
  memoType?: string;
  globalMemoTypeColumns?: { memoType: string; columns: { title: string; subtitle?: string }[] }[];
  ownerUser?: User | null;
  users?: User[];
  groups?: Group[];
  typography?: MemoTypography;
  /** The whole template field list (used to render fields placed in the body box). */
  templateFields?: MemoField[];
  /** Saved memo id — enables authorized download links for attachments. */
  memoId?: string;
  viewerId?: string;
  viewerRole?: string;
}

export function SectionRenderer({ field, value, formData, onChange, readonly, memoType, globalMemoTypeColumns, ownerUser, users, groups, typography, templateFields, memoId, viewerId, viewerRole }: SectionRendererProps) {
  // Effective typography: per-section override wins per-key, else template default
  const effectiveTypo = resolveFieldTypography(typography, field.typography);
  switch (field.type) {
    case 'section_title':
      return <SectionTitle label={field.label} readonly={readonly} />;

    case 'company_header': {
        const formRowField = formData ? Object.values(formData).find((v) => {
          if (v && typeof v === 'object' && !Array.isArray(v)) {
            const obj = v as Record<string, unknown>;
            return (
              obj.subject !== undefined ||
              obj.quotationNo !== undefined ||
              obj.attnTo !== undefined ||
              obj.auditor !== undefined ||
              obj.date !== undefined ||
              obj.from !== undefined
            );
          }
          return false;
        }) as Record<string, string> | undefined : undefined;

      return (
        <CompanyHeader
          config={field.fieldConfig as CompanyHeaderConfig | undefined}
          readonly={readonly}
          memoNumber={formData?.memoNumber as string}
          refNo={formRowField?.RefNo || formRowField?.refNo || (formData?.RefNo as string) || (formData?.refNo as string)}
          quotationNo={formRowField?.quotationNo}
          jobNo={formRowField?.jobNo}
          date={formRowField?.date}
          typography={effectiveTypo}
        />
      );
    }

    case 'checkbox_group':
      return (
        <CheckboxGroup
          config={field.fieldConfig as CheckboxGroupConfig | undefined}
          value={value as string[] | undefined}
          onChange={onChange as ((value: string[]) => void) | undefined}
          readonly={readonly}
        />
      );

    case 'dropdown_select':
      return (
        <DropdownSelect
          config={field.fieldConfig as DropdownSelectConfig | undefined}
          value={value as string | undefined}
          onChange={onChange as ((value: string) => void) | undefined}
          readonly={readonly}
          label={field.label}
        />
      );

    case 'memo_type':
      return (
        <MemoType
          config={field.fieldConfig as MemoTypeConfig | undefined}
          value={value as string | undefined}
          onChange={onChange as ((value: string) => void) | undefined}
          readonly={readonly}
          label={field.label}
        />
      );

    case 'form_row':
      return (
        <FormRow
          config={field.fieldConfig as FormRowConfig | undefined}
          value={value as Record<string, string> | undefined}
          onChange={onChange as ((value: Record<string, string>) => void) | undefined}
          readonly={readonly}
          memoType={memoType}
          users={users}
          typography={effectiveTypo}
        />
      );

    case 'body_text': {
      const formRowField = (templateFields || []).find((tf) => {
        if (tf.type !== 'form_row') return false;
        const cfg = (tf.fieldConfig || {}) as FormRowConfig;
        return (cfg.fields || []).some((f) => f.placement === 'content');
      });
      let leadingFields: { label: string; value: string }[] = [];
      if (formRowField) {
        const cfg = (formRowField.fieldConfig || {}) as FormRowConfig;
        const contentFields = (cfg.fields || []).filter((f) => f.placement === 'content');
        const rowValue = (formData?.[formRowField.id] as Record<string, unknown>) || {};
        leadingFields = contentFields.map((f) => {
          const raw = rowValue[f.name];
          const valueText = Array.isArray(raw) ? (raw as string[]).join(', ') : String(raw ?? '');
          return { label: f.label || f.name, value: valueText || '-' };
        });
      }
      return (
        <BodyText
          config={field.fieldConfig as BodyTextConfig | undefined}
          value={value as string | undefined}
          onChange={onChange as ((value: string) => void) | undefined}
          readonly={readonly}
          typography={effectiveTypo}
          leadingFields={leadingFields}
        />
      );
    }

    case 'approval_grid': {
      const formRowField = formData ? Object.values(formData).find((v) => {
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          const obj = v as Record<string, unknown>;
          return obj.subject !== undefined || obj.attnTo !== undefined;
        }
        return false;
      }) as Record<string, string> | undefined : undefined;
      const rawAttnTo = formRowField?.attnTo;
      const attnToUserIds: string[] = Array.isArray(rawAttnTo) ? rawAttnTo as string[] : (rawAttnTo ? [rawAttnTo as string] : []);
      const rawAuditor = formRowField?.auditor;
      const auditorUserIds: string[] = Array.isArray(rawAuditor) ? rawAuditor as string[] : (rawAuditor ? [rawAuditor as string] : []);
      return (
        <ApprovalGrid
          config={field.fieldConfig as ApprovalGridConfig | undefined}
          value={value as Record<string, { name?: string; signed?: boolean; date?: string; time?: string }> | undefined}
          onChange={onChange as ((value: Record<string, { name?: string; signed?: boolean; date?: string; time?: string }>) => void) | undefined}
          readonly={readonly}
          memoType={memoType}
          globalMemoTypeColumns={globalMemoTypeColumns}
          ownerUser={ownerUser}
          users={users}
          groups={groups}
          attnToUserIds={attnToUserIds}
          auditorUserIds={auditorUserIds}
        />
      );
    }

    case 'attachment':
      return (
        <AttachmentSection
          config={field.fieldConfig as AttachmentSectionConfig | undefined}
          value={value as MemoAttachment[] | undefined}
          onChange={onChange as ((value: MemoAttachment[]) => void) | undefined}
          readonly={readonly}
          ownerUser={ownerUser}
          memoId={memoId}
          userId={viewerId}
          userRole={viewerRole}
        />
      );

    default:
      return (
        <div className="border border-slate-900 p-3">
          <p className="text-sm text-slate-500">Unknown section type: {field.type}</p>
        </div>
      );
  }
}
