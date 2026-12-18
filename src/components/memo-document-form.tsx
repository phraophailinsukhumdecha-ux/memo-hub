'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TimeSelect } from '@/components/ui/time-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ApprovalGrid, SectionRenderer, AttachmentSection } from '@/components/memo-sections';
import { MemoTemplate, User, Group, ApprovalGridConfig, AttachmentSectionConfig, MemoAttachment, Memo, DepartmentHeadRule } from '@/types';
import { printMemo, buildMemoHtml } from '@/lib/memo-pdf';
import { PRINT_LINE_HEIGHT } from '@/lib/typography';
import { estimateA4Pages } from '@/lib/a4';
import { orderFieldsWithAttachmentsLast } from '@/lib/field-order';
import { subscribeToSettings } from '@/lib/settings';
import { buildApprovalGridValue } from '@/lib/approval-grid-build';
import {
  DepartmentHeadSelection,
  normalizeDepartmentHeadSelection,
  getSelectedDepartmentHeadUserIds,
} from '@/lib/department-heads';
import { Eye, Mail, Printer, Save, X, ArrowLeft } from 'lucide-react';
import { getAutoFieldValue } from '@/lib/memo-init';

interface MemoDocumentFormProps {
  templates: MemoTemplate[];
  selectedTemplate: MemoTemplate | null;
  formData: Record<string, unknown>;
  onSelectTemplate: (template: MemoTemplate) => void;
  onChange: (fieldId: string, value: unknown) => void;
  onSubmit: (action: 'publish' | 'draft') => void;
  onCancel: () => void;
  onBack?: () => void;
  creating: boolean;
  creatingAction?: 'publish' | 'draft';
  title?: string;
  ownerUser: User | null;
  users: User[];
}

export function MemoDocumentForm({
  templates,
  selectedTemplate,
  formData,
  onSelectTemplate,
  onChange,
  onSubmit,
  onCancel,
  onBack,
  creating,
  creatingAction,
  title,
  ownerUser,
  users,
}: MemoDocumentFormProps) {
  const [memoNumber, setMemoNumber] = useState<string>('');
  // Mobile only: the preview is hidden by default and opens as an overlay.
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [departmentHeadRules, setDepartmentHeadRules] = useState<DepartmentHeadRule[]>([]);

  useEffect(() => {
    const unsub = subscribeToSettings((settings) => {
      setDepartmentHeadRules(settings.departmentHeads || []);
    });
    return () => unsub();
  }, []);

  const autoHeadSelection = normalizeDepartmentHeadSelection(formData.__autoDeptHeads);
  const selectedAutoHeadUserIds = getSelectedDepartmentHeadUserIds(departmentHeadRules, autoHeadSelection);
  const enabledDepartmentHeads = departmentHeadRules.filter((rule) => rule.enabled);
  const fixedCheckerIds = selectedTemplate?.fixedCheckerIds || [];
  const fixedCheckerUsers = fixedCheckerIds
    .map((uid) => users.find((u) => u.id === uid))
    .filter((u): u is User => Boolean(u));

  const updateAutoHeadSelection = (next: DepartmentHeadSelection[]) => {
    onChange('__autoDeptHeads', next);
  };

  const toggleDepartmentHead = (rule: DepartmentHeadRule, checked: boolean) => {
    const next = autoHeadSelection.filter((item) => item.ruleId !== rule.id);
    if (checked) {
      next.push({
        ruleId: rule.id,
        // One name → select it automatically. Multiple names → start with none.
        userIds: rule.userIds.length === 1 ? [rule.userIds[0]] : [],
      });
    }
    next.sort(
      (a, b) =>
        departmentHeadRules.findIndex((r) => r.id === a.ruleId) -
        departmentHeadRules.findIndex((r) => r.id === b.ruleId)
    );
    updateAutoHeadSelection(next);
  };

  const toggleDepartmentHeadUser = (ruleId: string, userId: string) => {
    const next = autoHeadSelection.map((item) =>
      item.ruleId === ruleId
        ? {
            ...item,
            userIds: item.userIds.includes(userId)
              ? item.userIds.filter((id) => id !== userId)
              : [...item.userIds, userId],
          }
        : item
    );
    updateAutoHeadSelection(next);
  };

  /** Remove a department-head name from the chips above the dropdown. */
  const removeAutoHeadUser = (userId: string) => {
    const next = autoHeadSelection.flatMap((item) => {
      const rule = departmentHeadRules.find((r) => r.id === item.ruleId);
      if (!rule || !item.userIds.includes(userId)) return [item];
      const userIds = item.userIds.filter((id) => id !== userId);
      // A single-name department is selected as a whole, so clearing that
      // name also unchecks the department.
      if (rule.userIds.length <= 1) return [];
      return [{ ...item, userIds }];
    });
    updateAutoHeadSelection(next);
  };

  const hasIncompleteDepartmentHead = autoHeadSelection.some((item) => {
    const rule = departmentHeadRules.find((r) => r.id === item.ruleId);
    return Boolean(rule && rule.userIds.length > 1 && item.userIds.length === 0);
  });

  const urgentDays = Number(formData.__urgentDays) || 0;
  const isUrgent = Boolean(formData.__urgentDays) && urgentDays > 0;

  const previewApprovalGrid = useMemo(() => {
    if (!selectedTemplate) return undefined;
    return buildApprovalGridValue({
      formData,
      template: selectedTemplate,
      ownerUser,
      users,
      departmentHeads: departmentHeadRules,
    }).grid;
  }, [formData, selectedTemplate, ownerUser, users, departmentHeadRules]);

  const [pageEstimate, setPageEstimate] = useState<{ pages: number; overflow: boolean } | null>(null);

  // Warn when header + body + checker/approver names no longer fit on one A4
  // page. The height comes from the real print HTML so it matches Print/PDF.
  useEffect(() => {
    if (!selectedTemplate || !ownerUser) {
      setPageEstimate(null);
      return;
    }
    const timer = setTimeout(() => {
      try {
        const gridField = selectedTemplate.fields.find((f) => f.type === 'approval_grid');
        const measureFormData: Record<string, unknown> = { ...formData };
        if (gridField && previewApprovalGrid) {
          measureFormData[gridField.id] = previewApprovalGrid;
        }
        const now = new Date();
        const memo: Memo = {
          id: 'preview',
          memoNumber: memoNumber || 'ฉบับร่าง',
          templateId: selectedTemplate.id,
          templateName: selectedTemplate.name,
          status: 'draft',
          title: (formData.title as string) || selectedTemplate.name,
          formData: measureFormData,
          ownerId: ownerUser.id,
          ownerName: ownerUser.displayName || '',
          department: ownerUser.department || '',
          approvalRoute: [],
          currentApprovalIndex: 0,
          approvals: [],
          deadlineAt: now,
          createdAt: now,
          updatedAt: now,
        };
        const html = buildMemoHtml(memo, selectedTemplate, undefined, ownerUser, users, undefined, {
          lineHeight: PRINT_LINE_HEIGHT,
          fontSize: 12,
          hideAttachments: true,
          expandContent: true,
        });
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;visibility:hidden;pointer-events:none;';
        host.innerHTML = html;
        document.body.appendChild(host);
        try {
          const page = host.querySelector('#memo-print-content') as HTMLElement | null;
          const height = page ? page.getBoundingClientRect().height : 0;
          const pages = estimateA4Pages(height);
          setPageEstimate({ pages, overflow: pages > 1 });
        } finally {
          document.body.removeChild(host);
        }
      } catch {
        setPageEstimate(null);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [formData, selectedTemplate, ownerUser, users, previewApprovalGrid, memoNumber]);

  useEffect(() => {
    if (selectedTemplate) {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      for (const field of selectedTemplate.fields) {
        if (field.type === 'form_row') {
          const config = (field.fieldConfig || {}) as Record<string, unknown>;
          const fields = (config?.fields as Array<{ name: string; type: string; prefillToday?: boolean }>) || [];
          const currentVal = (formData[field.id] as Record<string, string>) || {};
          const updates: Record<string, string> = {};
          for (const f of fields) {
            if ((f.name === 'date' || f.prefillToday) && !currentVal[f.name]) updates[f.name] = dateStr;
            const auto = getAutoFieldValue(f.type, ownerUser);
            if (auto !== null && !currentVal[f.name]) updates[f.name] = auto;
          }
          if (Object.keys(updates).length > 0) {
            onChange(field.id, { ...currentVal, ...updates });
          }
        }
      }
    }
  }, [selectedTemplate, ownerUser]);

  useEffect(() => {
    if (!selectedTemplate || !ownerUser) return;
    const fetchMemoId = async () => {
      try {
        const res = await fetch(`/api/memo-id?department=${encodeURIComponent(ownerUser.department || '')}`);
        const data = await res.json();
        if (data.memoId) setMemoNumber(data.memoId);
      } catch { /* ignore */ }
    };
    fetchMemoId();
  }, [selectedTemplate, ownerUser]);

  if (!selectedTemplate) {
    return (
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-2xl p-8 text-center">
          <p className="text-slate-500">ไม่มีเทมเพลตให้เลือก</p>
          <Button variant="outline" className="mt-4" onClick={onCancel}>ปิด</Button>
        </div>
      </div>
    );
  }

  const renderField = (field: { id: string; name: string; label: string; type: string; required?: boolean; fieldConfig?: unknown }) => {
    const config = (field.fieldConfig || {}) as Record<string, unknown>;

    switch (field.type) {
      case 'form_row': {
        const fields = (config?.fields as Array<{ name: string; label: string; type: string; placeholder?: string; description?: string; options?: string[]; required?: boolean }>) || [];
        const value = (formData[field.id] as Record<string, string>) || {};
        const rawApprovers = value.attnTo;
        const approverIds: string[] = Array.isArray(rawApprovers)
          ? (rawApprovers as string[])
          : (rawApprovers ? [rawApprovers] : []);
        const rawCheckers = value.auditor;
        const dropdownAuditorIds: string[] = Array.isArray(rawCheckers)
          ? (rawCheckers as string[])
          : (rawCheckers ? [rawCheckers] : []);
        const checkboxField = selectedTemplate.fields.find((f) => f.type === 'checkbox_group');
        const checkboxConfig = checkboxField ? (checkboxField.fieldConfig || {}) as Record<string, unknown> : null;
        const checkboxOptions = (checkboxConfig?.options as string[]) || [];
        const checkboxValue = checkboxField ? (formData[checkboxField.id] as string[]) || [] : [];

        return (
          <div key={field.id} className="space-y-3">
            {fields.map((f, idx) => (
              <div key={f.name}>
                <div className="space-y-1">
                  <Label className="text-sm font-medium text-slate-700">
                    {f.label}
                    {(f.required || f.name === 'clientSpecific' || f.name === 'vendorSpecific') && <span className="text-red-500 ml-1">*</span>}
                  </Label>
                  {f.description && <p className="text-xs text-slate-500 mt-0.5">{f.description}</p>}
                  {f.type === 'date' ? (
                    <Input
                      type="date"
                      value={value[f.name] || ''}
                      onChange={(e) => onChange(field.id, { ...value, [f.name]: e.target.value })}
                    />
                  ) : f.type === 'dropdown' ? (
                    (f as Record<string, unknown>).inputType === 'text' ? (
                      <Input
                        value={value[f.name] || ''}
                        onChange={(e) => onChange(field.id, { ...value, [f.name]: e.target.value })}
                        placeholder={f.placeholder || 'กรอกข้อมูล'}
                      />
                    ) : (
                    (() => {
                      // CLIENT SPECIFIC / VENDOR SPECIFIC: at least one required,
                      // both may be selected. × clears the value to re-pick.
                      const isExclusive = f.name === 'clientSpecific' || f.name === 'vendorSpecific';
                      const currentVal = value[f.name] || '';
                      return (
                        <div className="flex items-center gap-1">
                          <div className="flex-1 min-w-0">
                            <SearchableSelect
                              value={currentVal}
                              onChange={(val) => onChange(field.id, { ...value, [f.name]: val })}
                              options={(f as Record<string, unknown>).options as string[] || []}
                              placeholder="เลือก"
                            />
                          </div>
                          {isExclusive && currentVal && (
                            <button
                              type="button"
                              onClick={() => onChange(field.id, { ...value, [f.name]: '' })}
                              title="ล้างค่า"
                              className="shrink-0 h-6 w-6 rounded-full text-sm leading-none text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      );
                    })()
                    )
                  ) : f.type === 'user_dropdown' ? (
                    <SearchableSelect
                      value={value[f.name] || ''}
                      onChange={(val) => onChange(field.id, { ...value, [f.name]: val })}
                      options={users.map((u) => ({ value: u.id, label: u.displayName }))}
                      placeholder="เลือกผู้อนุมัติ"
                    />
                  ) : f.type === 'auto_from' ? (
                    <Input value={value[f.name] || ownerUser?.displayName || ''} disabled className="bg-slate-50" />
                  ) : f.type === 'auto_dept' ? (
                    <Input value={value[f.name] || ownerUser?.department || ''} disabled className="bg-slate-50" />
                  ) : f.type === 'auto_position' ? (
                    <Input value={value[f.name] || ownerUser?.position || ''} disabled className="bg-slate-50" />
                  ) : f.type === 'auto_username' ? (
                    <Input value={value[f.name] || ownerUser?.username || ''} disabled className="bg-slate-50" />
                  ) : f.type === 'textarea' ? (
                    <Textarea
                      value={value[f.name] || ''}
                      onChange={(e) => onChange(field.id, { ...value, [f.name]: e.target.value })}
                      placeholder={f.placeholder || ''}
                      rows={3}
                    />
                  ) : f.type === 'time' ? (
                    <TimeSelect
                      value={value[f.name] || ''}
                      onChange={(val) => onChange(field.id, { ...value, [f.name]: val })}
                    />
                  ) : f.type === 'user_multiselect' ? (
                    <div className="space-y-1">
                      {f.name === 'auditor' && enabledDepartmentHeads.length > 0 && fixedCheckerIds.length === 0 && (() => {
                        return (
                          <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2">
                            <p className="text-xs font-semibold text-slate-600">หัวหน้าแผนกอัตโนมัติ</p>
                            <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                              {enabledDepartmentHeads.map((rule) => {
                                const ruleUsers = rule.userIds
                                  .map((uid) => users.find((u) => u.id === uid))
                                  .filter((u): u is User => Boolean(u));
                                const noUsers = ruleUsers.length === 0;
                                const allInDropdown =
                                  ruleUsers.length > 0 && ruleUsers.every((u) => dropdownAuditorIds.includes(u.id));
                                const allApprovers =
                                  ruleUsers.length > 0 && ruleUsers.every((u) => approverIds.includes(u.id));
                                const checked = autoHeadSelection.some((item) => item.ruleId === rule.id);
                                const disabled = noUsers || allInDropdown || allApprovers;
                                return (
                                  <label
                                    key={rule.id}
                                    className={`flex items-center gap-1.5 text-sm ${disabled ? 'text-slate-400' : 'cursor-pointer text-slate-700'}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={disabled}
                                      onChange={(e) => toggleDepartmentHead(rule, e.target.checked)}
                                      className="h-4 w-4 rounded"
                                    />
                                    <span>{rule.label || rule.department}</span>
                                    {noUsers && <span className="text-[11px]">(ยังไม่มีรายชื่อ)</span>}
                                    {!noUsers && allApprovers && <span className="text-[11px]">(เป็นผู้อนุมัติแล้ว)</span>}
                                    {!noUsers && !allApprovers && allInDropdown && <span className="text-[11px]">(มีใน Dropdown แล้ว)</span>}
                                  </label>
                                );
                              })}
                            </div>
                            {autoHeadSelection.map((selection) => {
                              const rule = departmentHeadRules.find((r) => r.id === selection.ruleId);
                              if (!rule || rule.userIds.length <= 1) return null;
                              return (
                                <div key={rule.id} className="space-y-1 pl-5">
                                  <p className="text-[11px] text-slate-500">เลือกชื่อจากแผนก {rule.label || rule.department}</p>
                                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                                    {rule.userIds.map((uid) => {
                                      const u = users.find((candidate) => candidate.id === uid);
                                      if (!u) return null;
                                      const inDropdown = dropdownAuditorIds.includes(uid);
                                      const isApprover = approverIds.includes(uid);
                                      const checked = selection.userIds.includes(uid);
                                      return (
                                        <label
                                          key={uid}
                                          className={`flex items-center gap-1 text-xs ${inDropdown || isApprover ? 'text-slate-400' : 'text-slate-700'}`}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={inDropdown || isApprover}
                                            onChange={() => toggleDepartmentHeadUser(rule.id, uid)}
                                            className="h-3.5 w-3.5 rounded"
                                          />
                                          <span>
                                            {u.displayName}
                                            {isApprover
                                              ? ' (เป็นผู้อนุมัติแล้ว)'
                                              : inDropdown
                                                ? ' (มีใน Dropdown แล้ว)'
                                                : ''}
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                      <div className="flex flex-wrap gap-1">
                        {(() => {
                          const raw = value[f.name];
                          const selected: string[] = Array.isArray(raw) ? raw as string[] : [];
                          const autoHeadIds = f.name === 'auditor' ? Array.from(new Set(selectedAutoHeadUserIds)) : [];
                          return (
                            <>
                              {selected.map((uid) => {
                                const u = users.find((usr) => usr.id === uid);
                                return (
                                  <span key={uid} className="inline-flex items-center gap-1 bg-slate-100 border rounded px-2 py-0.5 text-xs text-slate-900 font-medium">
                                    {u?.displayName || uid}
                                    <button type="button" onClick={() => {
                                      onChange(field.id, { ...value, [f.name]: selected.filter((v) => v !== uid) });
                                    }} className="text-red-400 hover:text-red-600">&times;</button>
                                  </span>
                                );
                              })}
                              {autoHeadIds.map((uid) => {
                                const u = users.find((usr) => usr.id === uid);
                                return (
                                  <span
                                    key={`auto-${uid}`}
                                    title="หัวหน้าแผนกอัตโนมัติ"
                                    className="inline-flex items-center gap-1 bg-slate-100 border rounded px-2 py-0.5 text-xs text-slate-900 font-medium"
                                  >
                                    {u?.displayName || uid}
                                    <button type="button" onClick={() => removeAutoHeadUser(uid)} className="text-red-400 hover:text-red-600">&times;</button>
                                  </span>
                                );
                              })}
                            </>
                          );
                        })()}
                      </div>
                      <SearchableSelect
                        value=""
                        onChange={(val) => {
                          const raw = value[f.name];
                          const selected: string[] = Array.isArray(raw) ? raw as string[] : [];
                          if (!val || selected.includes(val)) return;
                          if (f.name === 'auditor') {
                            if (selectedAutoHeadUserIds.includes(val)) {
                              alert('ชื่อนี้ถูกเลือกในหัวหน้าแผนกแล้ว กรุณาลบออกจากหัวหน้าแผนกก่อน');
                              return;
                            }
                            if (approverIds.includes(val)) {
                              alert('ชื่อนี้เป็นผู้อนุมัติอยู่แล้ว — ผู้ตรวจสอบและผู้อนุมัติต้องไม่เป็นคนเดียวกัน');
                              return;
                            }
                          }
                          if (f.name === 'attnTo' && !selectedTemplate.allowCheckerApproverOverlap) {
                            if (
                              dropdownAuditorIds.includes(val) ||
                              selectedAutoHeadUserIds.includes(val) ||
                              fixedCheckerIds.includes(val)
                            ) {
                              alert('ชื่อนี้เป็นผู้ตรวจสอบอยู่แล้ว — ผู้ตรวจสอบและผู้อนุมัติต้องไม่เป็นคนเดียวกัน');
                              return;
                            }
                          }
                          onChange(field.id, { ...value, [f.name]: [...selected, val] });
                        }}
                        options={(() => {
                          const raw = value[f.name];
                          const selected: string[] = Array.isArray(raw) ? raw as string[] : [];
                          return users.filter((u) => !selected.includes(u.id)).map((u) => ({ value: u.id, label: u.displayName }));
                        })()}
                        placeholder={
                          f.placeholder ||
                          (f.name === 'auditor'
                            ? 'เลือกผู้ตรวจสอบ'
                            : f.name === 'attnTo'
                              ? 'เลือกผู้อนุมัติ'
                              : 'เลือกผู้รับสำเนา')
                        }
                      />
                    </div>
                  ) : (
                    <Input
                      value={value[f.name] || ''}
                      onChange={(e) => onChange(field.id, { ...value, [f.name]: e.target.value })}
                      placeholder={f.placeholder || ''}
                    />
                  )}
                </div>
                {idx === 0 && checkboxField && checkboxOptions.length > 0 && (
                  <div className="flex flex-wrap gap-3 mt-2">
                    {checkboxOptions.map((opt) => (
                      <label key={opt} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checkboxValue.includes(opt)}
                          onChange={() => {
                            const newVal = checkboxValue.includes(opt)
                              ? checkboxValue.filter((v) => v !== opt)
                              : [...checkboxValue, opt];
                            onChange(checkboxField.id, newVal);
                          }}
                          className="h-4 w-4 rounded"
                        />
                        <span className="text-sm">{opt}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      }

      case 'body_text': {
        const lines = (config?.lines as number) || 12;
        const content = (formData[field.id] as string) || '';
        if (config?.readonly) {
          return (
            <div key={field.id} className="space-y-1">
              <Label className="text-sm font-medium text-slate-700">{field.label}</Label>
              <div className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
                {content || '-'}
              </div>
            </div>
          );
        }
        return (
          <div key={field.id} className="space-y-1">
            <Label className="text-sm font-medium text-slate-700">{field.label}</Label>
            <Textarea
              value={content}
              onChange={(e) => onChange(field.id, e.target.value)}
              placeholder="กรอกเนื้อหา..."
              className="min-h-[150px]"
              style={{ minHeight: `${lines * 1.5}rem` }}
            />
          </div>
        );
      }

      case 'checkbox_group':
        return null;

      case 'dropdown_select': {
        if (field.label === 'จุดประสงค์') return null;
        const options = (config?.options as string[]) || [];
        const placeholder = (config?.placeholder as string) || 'เลือก';
        const value = (formData[field.id] as string) || '';
        return (
          <div key={field.id} className="space-y-1">
            <Label className="text-sm font-medium text-slate-700">{field.label}</Label>
            <SearchableSelect value={value} onChange={(val) => onChange(field.id, val)} options={options} placeholder={placeholder} />
          </div>
        );
      }

      case 'approval_grid': {
        const gridConfig = config as unknown as ApprovalGridConfig;
        const formRowField = selectedTemplate.fields.find((f) => f.type === 'form_row');
        const formRowData = formRowField ? (formData[formRowField.id] as Record<string, string>) || {} : {};
        const rawAttnTo = formRowData.attnTo;
        const attnToUserIds: string[] = Array.isArray(rawAttnTo) ? rawAttnTo as string[] : (rawAttnTo ? [rawAttnTo] : []);
        const rawAuditor = formRowData.auditor;
        const auditorUserIds: string[] = Array.isArray(rawAuditor) ? rawAuditor as string[] : (rawAuditor ? [rawAuditor] : []);
        return (
          <div key={field.id} className="space-y-1">
            <Label className="text-sm font-medium text-slate-700">{field.label}</Label>
            <ApprovalGrid
              config={gridConfig}
              value={formData[field.id] as Record<string, { name?: string; userId?: string; signed?: boolean; date?: string; time?: string; signerTitle?: string; colTitle?: string }> | undefined}
              onChange={(val) => onChange(field.id, val)}
              readonly={false}
              ownerUser={ownerUser}
              users={users}
              attnToUserIds={attnToUserIds}
              auditorUserIds={auditorUserIds}
            />
          </div>
        );
      }

      case 'section_title':
      case 'company_header':
      case 'memo_type':
        return null;

      case 'attachment': {
        const attachmentConfig = config as unknown as AttachmentSectionConfig;
        return (
          <div key={field.id}>
            <AttachmentSection
              config={attachmentConfig}
              value={formData[field.id] as MemoAttachment[] | undefined}
              onChange={(val) => onChange(field.id, val)}
              ownerUser={ownerUser}
            />
          </div>
        );
      }

      default:
        return (
          <div key={field.id} className="space-y-1">
            <Label className="text-sm font-medium text-slate-700">{field.label}</Label>
            <Input
              value={(formData[field.id] as string) || ''}
              onChange={(e) => onChange(field.id, e.target.value)}
            />
          </div>
        );
    }
  };

  const handlePreviewPrint = () => {
    if (!selectedTemplate) return;
    const now = new Date();
    const previewMemo: Memo = {
      id: `preview-${Date.now()}`,
      memoNumber: memoNumber || 'ฉบับร่าง',
      templateId: selectedTemplate.id,
      templateName: selectedTemplate.name,
      status: 'draft',
      title: (formData.title as string) || selectedTemplate.name,
      formData,
      ownerId: ownerUser?.id || '',
      ownerName: ownerUser?.displayName || '',
      department: ownerUser?.department || '',
      approvalRoute: [],
      currentApprovalIndex: 0,
      approvals: [],
      deadlineAt: now,
      createdAt: now,
      updatedAt: now,
    };
    printMemo(previewMemo, selectedTemplate, undefined, ownerUser, users);
  };

  const handleBack = () => {
    if (!onBack) return;
    if (window.confirm('ต้องการย้อนกลับหรือไม่? ข้อมูลที่กรอกไว้จะไม่ถูกบันทึก')) {
      onBack();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 max-sm:p-0">
      <div className="bg-white rounded-xl shadow-2xl w-[95vw] max-w-[1400px] h-[95vh] flex flex-col max-sm:h-dvh max-sm:w-full max-sm:max-w-none max-sm:rounded-none" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="shrink-0 bg-white border-b px-6 py-4 flex items-center justify-between gap-2 max-sm:px-3 max-sm:py-3">
          <div className="flex items-center gap-1 min-w-0">
            {onBack && (
              <Button variant="ghost" size="icon" onClick={handleBack} title="ย้อนกลับ">
                <ArrowLeft className="h-5 w-5 text-slate-900" />
              </Button>
            )}
            <h2 className="text-lg font-bold text-slate-900 max-sm:text-base truncate">{title || 'สร้าง Memo ใหม่'}</h2>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="sm:hidden"
              onClick={() => setShowMobilePreview((v) => !v)}
              title="ดูตัวอย่างเอกสาร"
            >
              <Eye className="h-5 w-5 text-slate-900" />
            </Button>
            <Button variant="ghost" size="icon" onClick={onCancel}>
              <X className="h-5 w-5 text-slate-900" />
            </Button>
          </div>
        </div>

        {/* Split Panel */}
        <div className="flex-1 flex overflow-hidden max-sm:flex-col max-sm:overflow-y-auto">
          {/* Left: Form Fields */}
          <div className="w-1/2 overflow-y-auto border-r max-sm:w-full max-sm:border-r-0 max-sm:border-b">
            <div className="p-6 space-y-4 max-sm:p-3">
              <h3 className="text-sm font-semibold text-slate-700">กรอกข้อมูล Memo</h3>
              {fixedCheckerUsers.length > 0 && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-600">ผู้ตรวจสอบ (กำหนดอัตโนมัติ)</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {fixedCheckerUsers.map((u) => (
                      <span
                        key={u.id}
                        className="inline-flex items-center gap-1 rounded border bg-white px-2 py-0.5 text-xs font-medium text-slate-900"
                      >
                        {u.displayName}
                        {u.department ? ` (${u.department})` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {selectedTemplate.fields.filter((f) => f.type !== 'memo_type' && f.type !== 'section_title' && f.type !== 'company_header' && f.type !== 'approval_grid').map((field) => renderField(field))}
            </div>
          </div>

          {/* Right: Memo Preview */}
          <div className={`w-1/2 overflow-y-auto bg-slate-100 p-6 max-sm:fixed max-sm:inset-0 max-sm:z-10 max-sm:w-full max-sm:bg-white max-sm:p-3 ${showMobilePreview ? 'block' : 'max-sm:hidden'}`}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">ตัวอย่าง Memo</h3>
              <Button
                variant="ghost"
                size="icon"
                className="sm:hidden"
                onClick={() => setShowMobilePreview(false)}
                title="ปิดตัวอย่าง"
              >
                <X className="h-5 w-5 text-slate-900" />
              </Button>
            </div>
            <div className="memo-font bg-white border-2 border-slate-900 text-sm memo-mobile-fit">
              <div className="p-4 space-y-0">
                {orderFieldsWithAttachmentsLast(selectedTemplate.fields.filter((f) => f.type !== 'memo_type' && f.type !== 'checkbox_group' && !(f.type === 'dropdown_select' && f.label === 'จุดประสงค์'))).map((field) => (
                  <SectionRenderer
                    key={field.id}
                    field={field}
                    value={field.type === 'approval_grid' ? previewApprovalGrid : formData[field.id]}
                    formData={{
                      ...formData as Record<string, unknown>,
                      memoNumber: memoNumber,
                    }}
                    readonly={true}
                    ownerUser={ownerUser}
                    users={users}
                    typography={selectedTemplate.typography}
                    templateFields={selectedTemplate.fields}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {pageEstimate?.overflow && (
          <div className="shrink-0 border-t border-amber-300 bg-amber-50 px-6 py-2 text-sm text-amber-900 max-sm:px-3">
            <p className="font-semibold">⚠ เอกสารยาวเกิน 1 หน้า A4 (ประมาณ {pageEstimate.pages} หน้า)</p>
            <p className="text-xs text-amber-800">
              หัวกระดาษ + เนื้อหา + รายชื่อผู้ตรวจ/ผู้อนุมัติ รวมกันเกิน 1 หน้า — การพิมพ์และ PDF จะแสดงเพียงหน้าแรก
            </p>
          </div>
        )}

        {/* Footer */}
        <div className="shrink-0 bg-white border-t px-6 py-4 flex items-center justify-end gap-2 max-sm:flex-wrap max-sm:px-3 max-sm:py-3">
          <div className="mr-auto flex flex-wrap items-center gap-2 max-sm:order-first max-sm:w-full">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={formData.__urgentDays !== undefined && formData.__urgentDays !== null}
                onChange={(e) => onChange('__urgentDays', e.target.checked ? '' : undefined)}
                className="h-4 w-4 rounded"
              />
              ขออนุมัติแบบเร่งด่วน
            </label>
            {formData.__urgentDays !== undefined && formData.__urgentDays !== null && (
              <Select
                value={String(formData.__urgentDays || '')}
                onValueChange={(value) => onChange('__urgentDays', Number(value))}
              >
                <SelectTrigger className="h-8 w-44 max-sm:w-full">
                  <SelectValue placeholder="เลือกจำนวนวัน" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">3 Days</SelectItem>
                  <SelectItem value="7">7 Days</SelectItem>
                  <SelectItem value="14">14 Days</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
          <Button variant="outline" onClick={handlePreviewPrint} disabled={creating} className="max-sm:hidden">
            <Printer className="h-4 w-4 mr-1" />
            พิมพ์ / พรีวิว
          </Button>
          <Button variant="outline" onClick={onCancel} disabled={creating} className="max-sm:flex-1">
            ยกเลิก
          </Button>
          <Button variant="outline" onClick={() => onSubmit('draft')} disabled={creating} className="max-sm:flex-1">
            <Save className="h-4 w-4 mr-1" />
            {creating && creatingAction === 'draft' ? 'กำลังบันทึก...' : 'บันทึกแบบร่าง'}
          </Button>
          <Button onClick={() => {
            if (hasIncompleteDepartmentHead) {
              alert('กรุณาเลือกรายชื่อหัวหน้าแผนกอย่างน้อย 1 คนสำหรับแผนกที่เลือก');
              return;
            }
            if (formData.__urgentDays !== undefined && formData.__urgentDays !== null && !urgentDays) {
              alert('กรุณาเลือกระยะเวลาอนุมัติเร่งด่วน (3 / 7 / 14 วัน)');
              return;
            }
            if (pageEstimate?.overflow) {
              const proceed = window.confirm(
                `เอกสารนี้ยาวประมาณ ${pageEstimate.pages} หน้า A4 (เกิน 1 หน้า)\n` +
                  'เมื่อพิมพ์หรือดาวน์โหลด PDF ระบบจะแสดงเพียงหน้าแรก\n\nต้องการสร้าง Memo ต่อหรือไม่?'
              );
              if (!proceed) return;
            }
            onSubmit('publish');
          }} disabled={creating} className="bg-slate-900 hover:bg-slate-800 max-sm:order-first max-sm:w-full">
            <Mail className="h-4 w-4 mr-1" />
            {creating && creatingAction !== 'draft' ? 'กำลังสร้าง...' : 'สร้าง Memo และส่งอีเมล'}
          </Button>
        </div>
      </div>
    </div>
  );
}
