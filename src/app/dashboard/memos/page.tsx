'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Plus, Search, Printer, X, Pencil, Trash2, Copy, Mail, CalendarClock } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useDashboardTitle } from '@/app/dashboard/layout';
import { subscribeToMemos, createMemo, updateMemoDraft, deleteMemo } from '@/lib/memos';
import { subscribeToTemplates } from '@/lib/templates';
import { subscribeToUsers } from '@/lib/users';
import { printMemo } from '@/lib/memo-pdf';
import { formatActionDate, formatActionTime } from '@/lib/datetime';
import { orderFieldsWithAttachmentsLast } from '@/lib/field-order';
import { getMemoDisplaySubject } from '@/lib/memo-subject';
import { getMemoUrgentDays } from '@/lib/urgent';
import { buildApprovalGridValue } from '@/lib/approval-grid-build';
import { normalizeDepartmentHeadSelection, getSelectedDepartmentHeadUserIds } from '@/lib/department-heads';
import { buildInitialMemoFormData } from '@/lib/memo-init';
import { getApprovalRecipients, isCheckerColumn, findApprovalGrid } from '@/lib/approval-flow';
import { subscribeToSettings } from '@/lib/settings';
import { Memo, MemoTemplate, User, DepartmentHeadRule } from '@/types';
import { resolveTypography } from '@/lib/typography';
import { MemoDocumentForm } from '@/components/memo-document-form';
import { MemoTemplatePickerDialog } from '@/components/memo-template-picker-dialog';
import { MemoTypeBadge } from '@/components/memo-type-badge';
import { SectionRenderer } from '@/components/memo-sections';
import { MemoRemarks } from '@/components/memo-remarks';
import { ListPagination } from '@/components/list-pagination';

function CompactDateTime({ date }: { date: Date }) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear() + 543;
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return <span className="whitespace-nowrap text-xs">{`${day}/${month}/${year} ${hour}:${minute}`}</span>;
}

function getDeadlineTime(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  const maybe = value as { toDate?: () => Date };
  if (typeof maybe.toDate === 'function') return maybe.toDate().getTime();
  const parsed = new Date(value as string | number).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Overdue or auto-cancelled memos are the only ones an admin may extend. */
function canExtendDeadline(memo: Memo): boolean {
  if (memo.status !== 'new' && memo.status !== 'waiting' && memo.status !== 'cancel') return false;
  const deadline = getDeadlineTime(memo.deadlineAt);
  return deadline > 0 && deadline < Date.now();
}

function formatDeadline(value: unknown): string {
  const time = getDeadlineTime(value);
  return time > 0 ? new Date(time).toLocaleString('th-TH') : '-';
}

export default function MemosPage() {
  const { user, isAdmin } = useAuth();
  const { setTitle } = useDashboardTitle();
  const [memos, setMemos] = useState<Memo[]>([]);
  const [templates, setTemplates] = useState<MemoTemplate[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [templateFilter, setTemplateFilter] = useState('all');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  const [isCreating, setIsCreating] = useState(false);
  const [isTemplatePickerOpen, setIsTemplatePickerOpen] = useState(false);
  const [selectedTemplateObj, setSelectedTemplateObj] = useState<MemoTemplate | null>(null);
  const [sectionFormData, setSectionFormData] = useState<Record<string, unknown>>({});
  const [creating, setCreating] = useState(false);
  const [creatingAction, setCreatingAction] = useState<'publish' | 'draft'>('publish');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [departmentHeads, setDepartmentHeads] = useState<DepartmentHeadRule[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedMemo, setSelectedMemo] = useState<Memo | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailHtml, setDetailHtml] = useState('');

  const openMemoDetail = (memo: Memo) => {
    setSelectedMemo(memo);
    setIsDetailOpen(true);
    setDetailHtml('');
    fetch(`/api/memo-id-html?id=${memo.id}`)
      .then((res) => res.text())
      .then(setDetailHtml)
      .catch(() => setDetailHtml(''));
  };
  const [resendMemo, setResendMemo] = useState<Memo | null>(null);
  const [resendSelected, setResendSelected] = useState<Set<string>>(new Set());
  const [resendSending, setResendSending] = useState(false);
  const [extendMemo, setExtendMemo] = useState<Memo | null>(null);
  const [extendDays, setExtendDays] = useState('');
  const [extendSaving, setExtendSaving] = useState(false);
  const extendDaysNumber = Number(extendDays);
  const extendDaysValid = Number.isInteger(extendDaysNumber) && extendDaysNumber >= 1 && extendDaysNumber <= 365;

  useEffect(() => { setTitle('Memo ทั้งหมด'); }, [setTitle]);

  useEffect(() => {
    if (!user) return;

    const unsubscribeMemos = subscribeToMemos((data) => {
      // One row per memo, regardless of how many columns a user occupies.
      setMemos(Array.from(new Map(data.map((memo) => [memo.id, memo])).values()));
    });

    const unsubscribeTemplates = subscribeToTemplates((data) => {
      setTemplates(data);
    });

    const unsubscribeUsers = subscribeToUsers((data) => {
      setAllUsers(data);
    });

    const unsubscribeSettings = subscribeToSettings((settings) => {
      setDepartmentHeads(settings.departmentHeads || []);
    });

    return () => {
      unsubscribeMemos();
      unsubscribeTemplates();
      unsubscribeUsers();
      unsubscribeSettings();
    };
  }, [user]);

  const filteredMemos = memos.filter((memo) => {
    const needle = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !needle ||
      memo.title.toLowerCase().includes(needle) ||
      getMemoDisplaySubject(memo).toLowerCase().includes(needle) ||
      memo.id.toLowerCase().includes(needle) ||
      memo.memoNumber.toLowerCase().includes(needle) ||
      memo.ownerName.toLowerCase().includes(needle);
    const matchesStatus = statusFilter === 'all' || memo.status === statusFilter;
    const matchesTemplate = templateFilter === 'all' || memo.templateId === templateFilter;
    return matchesSearch && matchesStatus && matchesTemplate;
  });

  const getMemoTemplateLabel = (memo: Memo) =>
    templates.find((t) => t.id === memo.templateId)?.name || memo.templateName || 'Memo';

  const totalPages = Math.max(1, Math.ceil(filteredMemos.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageMemos = filteredMemos.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const initFormData = (t: MemoTemplate) => buildInitialMemoFormData(t, user);

  const openDraft = (memo: Memo) => {
    const t = templates.find((tpl) => tpl.id === memo.templateId);
    if (!t) {
      alert('ไม่พบเทมเพลตของ Memo นี้');
      return;
    }
    setSelectedTemplateObj(t);
    setSectionFormData({ ...memo.formData });
    setEditingDraftId(memo.id);
    setIsCreating(true);
  };

  const handleDuplicate = (memo: Memo) => {
    const t = templates.find((tpl) => tpl.id === memo.templateId);
    if (!t) {
      alert('ไม่พบเทมเพลตของ Memo นี้');
      return;
    }
    const data: Record<string, unknown> = JSON.parse(JSON.stringify(memo.formData || {}));
    delete data.memoNumber;
    const fresh = initFormData(t);
    const gridField = t.fields.find((f) => f.type === 'approval_grid');
    if (gridField) data[gridField.id] = fresh[gridField.id];
    const rowField = t.fields.find((f) => f.type === 'form_row');
    if (rowField && data[rowField.id] && typeof data[rowField.id] === 'object') {
      const row = data[rowField.id] as Record<string, unknown>;
      const cfg = (rowField.fieldConfig || {}) as { fields?: Array<{ name: string; type?: string }> };
      for (const f of cfg.fields || []) {
        if (f.name === 'date' || f.type === 'auto_from' || f.type === 'auto_dept') delete row[f.name];
      }
    }
    setSelectedTemplateObj(t);
    setSectionFormData(data);
    setEditingDraftId(null);
    setIsCreating(true);
  };

  const handleCreateMemo = async (action: 'publish' | 'draft') => {
    if (!selectedTemplateObj || !user) return;
    const isDraftSave = action === 'draft';

    if (!isDraftSave) {
      // Validate required fields in form_row
      const formRowField = selectedTemplateObj.fields.find((f) => f.type === 'form_row');
      if (formRowField) {
        const config = (formRowField.fieldConfig || {}) as { fields?: Array<{ name: string; label: string; required?: boolean }> };
        const fields = config.fields || [];
        const value = (sectionFormData[formRowField.id] as Record<string, string>) || {};
        // Department-head checkboxes are stored at the top level, not inside
        // the form row, and still count as checkers.
        const autoHeadUserIds = getSelectedDepartmentHeadUserIds(
          departmentHeads,
          normalizeDepartmentHeadSelection(sectionFormData.__autoDeptHeads)
        );
        for (const f of fields) {
          // CLIENT/VENDOR SPECIFIC are validated together below (at least one)
          if (f.name === 'clientSpecific' || f.name === 'vendorSpecific') continue;
          const fieldValue = value[f.name];
          const hasFieldValue = Array.isArray(fieldValue)
            ? (fieldValue as unknown[]).length > 0
            : Boolean(fieldValue);
          const coveredByDepartmentHead = f.name === 'auditor' && autoHeadUserIds.length > 0;
          if (f.required && !hasFieldValue && !coveredByDepartmentHead) {
            alert(`กรุณากรอก "${f.label}" (จำเป็น)`);
            return;
          }
        }

        // Validate CLIENT SPECIFIC / VENDOR SPECIFIC only for templates that
        // actually define those fields (the main Memo template).
        const hasClientVendorFields = fields.some(
          (f) => f.name === 'clientSpecific' || f.name === 'vendorSpecific'
        );
        if (hasClientVendorFields && !value.clientSpecific && !value.vendorSpecific) {
          alert('กรุณาเลือก CLIENT SPECIFIC หรือ VENDOR SPECIFIC อย่างน้อย 1 อัน');
          return;
        }

        // At least one recipient required before publishing
        const attnTo = Array.isArray(value.attnTo) ? (value.attnTo as unknown[]).length > 0 : Boolean(value.attnTo);
        const auditor = Array.isArray(value.auditor) ? (value.auditor as unknown[]).length > 0 : Boolean(value.auditor);
        if (!attnTo && !auditor && autoHeadUserIds.length === 0 && (selectedTemplateObj.fixedCheckerIds || []).length === 0) {
          alert('กรุณาเลือก ATTN To หรือ Checked by อย่างน้อย 1 คน');
          return;
        }
      }
    }

    setCreating(true);
    setCreatingAction(action);
    try {
      const formData = { ...sectionFormData };

      // Ensure approval grid columns are populated from ATTN TO / Auditor before saving
      const gridField = selectedTemplateObj.fields.find((f) => f.type === 'approval_grid');
      if (gridField) {
        const existingGrid = (formData[gridField.id] as Record<string, {
          name?: string; userId?: string; signerTitle?: string; colTitle?: string; date?: string; time?: string;
        }>) || {};
        const built = buildApprovalGridValue({
          formData,
          template: selectedTemplateObj,
          ownerUser: user,
          users: allUsers,
          departmentHeads,
          existingGrid,
        });
        if (built.approvers.some((u) => u.id === user.id)) {
          throw new Error(
            'ผู้สร้าง Memo ไม่สามารถเป็นผู้อนุมัติ (ATTN TO) ของ Memo ตนเองได้ — เลือกได้เฉพาะผู้ตรวจสอบ'
          );
        }
        // A memo may not have the same person as both checker and approver.
        // Drafts stay saveable; publishing is what gets blocked.
        const duplicate = built.checkers.find((checker) =>
          built.approvers.some((approver) => approver.id === checker.id)
        );
        if (!isDraftSave && duplicate && !selectedTemplateObj.allowCheckerApproverOverlap) {
          throw new Error(
            `ผู้ตรวจสอบและผู้อนุมัติต้องไม่เป็นคนเดียวกัน (${duplicate.displayName})`
          );
        }
        formData[gridField.id] = built.grid;
      }

      let memoId: string;
      if (editingDraftId) {
        await updateMemoDraft(editingDraftId, formData, user.id, !isDraftSave);
        memoId = editingDraftId;
      } else {
        memoId = await createMemo(selectedTemplateObj.id, selectedTemplateObj.name, formData, user.id, user.displayName, user.department, isDraftSave ? 'draft' : undefined);
      }
      setIsCreating(false);
      setSelectedTemplateObj(null);
      setSectionFormData({});
      setEditingDraftId(null);

      if (isDraftSave) {
        alert('บันทึกแบบร่างสำเร็จ');
        return;
      }

      // Publish: send email automatically
      if (memoId) {
        const grid = findApprovalGrid(formData);
        if (grid) {
          const approverEntries: Array<{ email: string; colKey: string }> = [];
          for (const colKey of Object.keys(grid)) {
            if (!colKey.startsWith('col_') || colKey === 'col_0') continue;
            const col = grid[colKey];
            if (!col?.userId) continue;
            // The creator may check their own memo, but never approve it —
            // so no approval email for their approver columns.
            if (col.userId === user.id && !isCheckerColumn(col)) continue;
            const approver = allUsers.find((u) => u.id === col.userId);
            if (approver?.email) approverEntries.push({ email: approver.email, colKey });
          }
          approverEntries.sort((a, b) => {
            const ai = parseInt((a.colKey.split('_')[1] || '0'), 10);
            const bi = parseInt((b.colKey.split('_')[1] || '0'), 10);
            return ai - bi;
          });
          const approverEmails: string[] = approverEntries.map((e) => e.email);
          // CC users get a view-only email (no approve/reject) — handled separately
          const ccEmails: string[] = [];
          const emailRowField = selectedTemplateObj.fields.find((f) => f.type === 'form_row');
          if (emailRowField) {
            const formRowData = (formData[emailRowField.id] as Record<string, string>) || {};
            const ccUserIds: string[] = Array.isArray(formRowData.cc) ? formRowData.cc : [];
            for (const ccId of ccUserIds) {
              const ccUser = allUsers.find((u) => u.id === ccId);
              if (ccUser?.email && !approverEmails.includes(ccUser.email)) ccEmails.push(ccUser.email);
            }
          }
          if (approverEmails.length > 0) {
            try {
              const res = await fetch('/api/send-memo-email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ memoId, toEmails: approverEmails, ccEmails }),
              });
              const data = await res.json();
              if (data.ok) {
                alert('สร้าง Memo และส่งอีเมลสำเร็จ!');
              } else {
                alert('สร้าง Memo สำเร็จ แต่ส่งอีเมลไม่สำเร็จ: ' + (data.message || data.error || ''));
              }
            } catch {
              alert('สร้าง Memo สำเร็จ แต่ไม่สามารถส่งอีเมลได้');
            }
          } else {
            alert('สร้าง Memo สำเร็จ!');
          }
        } else {
          alert('สร้าง Memo สำเร็จ!');
        }
      }
    } catch (error) {
      console.error('Error creating memo:', error);
      alert('เกิดข้อผิดพลาด: ' + (error instanceof Error ? error.message : 'ไม่ทราบสาเหตุ'));
    } finally {
      setCreating(false);
    }
  };

  const handleSectionChange = (fieldId: string, value: unknown) => {
    setSectionFormData((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleDeleteMemo = async (memoId: string) => {
    if (!confirm('คุณต้องการลบ Memo นี้ใช่หรือไม่? การลบไม่สามารถย้อนกลับได้')) return;
    try {
      await deleteMemo(memoId, user);
    } catch (e) {
      console.error('Error deleting memo:', e);
      alert('ไม่สามารถลบ Memo ได้');
    }
  };

  const handlePrint = (memo: Memo) => {
    const tpl = templates.find((t) => t.id === memo.templateId);
    const ownerUserData = allUsers.find((u) => u.id === memo.ownerId) || null;
    printMemo(memo, tpl, undefined, ownerUserData, allUsers, []);
  };

  const openResendDialog = (memo: Memo) => {
    setResendMemo(memo);
    setResendSelected(new Set());
  };

  const toggleResendRecipient = (email: string) => {
    setResendSelected((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const handleResendEmail = async () => {
    if (!resendMemo || resendSelected.size === 0) return;
    setResendSending(true);
    try {
      const res = await fetch(`/api/memos/${resendMemo.id}/resend-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emails: [...resendSelected] }),
      });
      const data = await res.json();
      if (data.ok) {
        alert(data.message || 'ส่งอีเมลซ้ำสำเร็จ');
        setResendMemo(null);
        setResendSelected(new Set());
      } else {
        alert(data.message || data.error || 'ส่งอีเมลซ้ำไม่สำเร็จ');
      }
    } catch {
      alert('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setResendSending(false);
    }
  };

  const openExtendDialog = (memo: Memo) => {
    setExtendMemo(memo);
    setExtendDays('');
  };

  const closeExtendDialog = () => {
    if (extendSaving) return;
    setExtendMemo(null);
    setExtendDays('');
  };

  const handleExtendMemo = async () => {
    if (!extendMemo || !extendDaysValid || !user) return;
    setExtendSaving(true);
    try {
      const res = await fetch(`/api/memos/${extendMemo.id}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          days: extendDaysNumber,
          adminId: user.id,
          adminName: user.displayName,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        alert(data.message || 'ขยายเวลาสำเร็จ');
        setExtendMemo(null);
        setExtendDays('');
      } else {
        alert(data.error || 'ขยายเวลาไม่สำเร็จ');
      }
    } catch {
      alert('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setExtendSaving(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'new': return <Badge variant="new">ใหม่</Badge>;
      case 'waiting': return <Badge variant="waiting">รออนุมัติ</Badge>;
      case 'approved': return <Badge variant="approved">อนุมัติแล้ว</Badge>;
      case 'rejected': return <Badge variant="rejected">ปฏิเสธ</Badge>;
      case 'cancel': return <Badge variant="cancel">ยกเลิก</Badge>;
      case 'draft': return <Badge variant="draft">แบบร่าง</Badge>;
      default: return <Badge>{status}</Badge>;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between max-sm:flex-col max-sm:items-stretch max-sm:gap-2">
        <div className="flex flex-wrap items-center gap-2 max-sm:flex-col max-sm:items-stretch">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-600" />
            <Input
              placeholder="ค้นหา Memo..."
              className="w-64 pl-8 max-sm:w-full"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            />
          </div>
          <Select value={templateFilter} onValueChange={(v) => { setTemplateFilter(v); setPage(1); }}>
            <SelectTrigger className="w-64 max-sm:w-full" aria-label="กรองตามประเภท Memo">
              <SelectValue placeholder="ทุกประเภท" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ทุกประเภท</SelectItem>
              {templates.map((t) => (
                <SelectItem key={t.id} value={t.id} className="break-words">
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="w-40 max-sm:w-full" aria-label="กรองตามสถานะ">
              <SelectValue placeholder="สถานะ" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ทั้งหมด</SelectItem>
              <SelectItem value="draft">แบบร่าง</SelectItem>
              <SelectItem value="new">ใหม่</SelectItem>
              <SelectItem value="waiting">รออนุมัติ</SelectItem>
              <SelectItem value="approved">อนุมัติแล้ว</SelectItem>
              <SelectItem value="rejected">ปฏิเสธ</SelectItem>
              <SelectItem value="cancel">ยกเลิก</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button onClick={() => { setEditingDraftId(null); setSelectedTemplateObj(null); setSectionFormData({}); setIsTemplatePickerOpen(true); }} className="max-sm:w-full">
          <Plus className="mr-2 h-4 w-4" />
          สร้าง Memo ใหม่
        </Button>
      </div>

      <div className="rounded-lg border bg-white max-sm:hidden">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[14%] whitespace-nowrap">เลขที่ Memo</TableHead>
                <TableHead>หัวข้อ</TableHead>
                <TableHead className="w-[9%] whitespace-nowrap">สถานะ</TableHead>
                <TableHead className="w-[13%] whitespace-nowrap hidden md:table-cell">ผู้สร้าง</TableHead>
                <TableHead className="w-[13%] whitespace-nowrap hidden md:table-cell">วันที่สร้าง</TableHead>
                <TableHead className="w-[13%] whitespace-nowrap hidden md:table-cell">Deadline</TableHead>
                <TableHead className="w-[18%]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMemos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-slate-600 py-8">
                    ไม่พบข้อมูล Memo
                  </TableCell>
                </TableRow>
              ) : (
                pageMemos.map((memo) => (
                  <TableRow key={memo.id}>
                    <TableCell className="font-mono text-sm whitespace-nowrap cursor-pointer hover:text-blue-600" onClick={() => openMemoDetail(memo)}>
                      <div className="flex items-center gap-1.5">
                        {memo.id}
                        {getMemoUrgentDays(memo) !== null && (
                          <span
                            title={`ขออนุมัติเร่งด่วน ${getMemoUrgentDays(memo)} วัน`}
                            className="text-[11px] font-semibold text-red-600"
                          >
                            ด่วน
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium cursor-pointer hover:text-blue-600" onClick={() => openMemoDetail(memo)}>
                      <div className="min-w-0 space-y-1">
                        <div className="truncate">{getMemoDisplaySubject(memo)}</div>
                        <MemoTypeBadge label={getMemoTemplateLabel(memo)} />
                      </div>
                    </TableCell>
                    <TableCell>{getStatusBadge(memo.status)}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="truncate">{memo.ownerName}</div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell"><CompactDateTime date={memo.createdAt} /></TableCell>
                    <TableCell className="hidden md:table-cell">{memo.status === 'draft' ? '—' : <CompactDateTime date={memo.deadlineAt} />}</TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-1">
                        {memo.status === 'draft' && memo.ownerId === user?.id ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openDraft(memo)}
                            title="แก้ไข"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="invisible pointer-events-none"
                            tabIndex={-1}
                            aria-hidden
                            title="แก้ไข"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDuplicate(memo)}
                          title="Dup เอกสาร"
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="max-sm:hidden"
                          onClick={() => handlePrint(memo)}
                          title="พิมพ์"
                        >
                          <Printer className="h-4 w-4" />
                        </Button>
                        {memo.status !== 'draft' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openResendDialog(memo)}
                            title="ส่งเมลซ้ำ"
                          >
                            <Mail className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => handleDeleteMemo(memo.id)}
                          title="ลบ"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        {canExtendDeadline(memo) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-amber-600 hover:text-amber-700"
                            onClick={() => openExtendDialog(memo)}
                            title="ขยายเวลา"
                          >
                            <CalendarClock className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
      </div>

      {/* Mobile card list (table is hidden below sm) */}
      <div className="space-y-2 sm:hidden">
        {filteredMemos.length === 0 ? (
          <div className="rounded-lg border bg-white p-8 text-center text-slate-600">
            ไม่พบข้อมูล Memo
          </div>
        ) : (
          pageMemos.map((memo) => (
            <div key={memo.id} className="rounded-lg border bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => openMemoDetail(memo)}
                >
                  <p className="flex items-center gap-1.5 font-mono text-xs text-slate-500">
                    {memo.id}
                    {getMemoUrgentDays(memo) !== null && (
                      <span
                        title={`ขออนุมัติเร่งด่วน ${getMemoUrgentDays(memo)} วัน`}
                        className="text-[11px] font-semibold text-red-600"
                      >
                        ด่วน
                      </span>
                    )}
                  </p>
                  <p className="truncate text-sm font-medium text-slate-900">{getMemoDisplaySubject(memo)}</p>
                  <div className="mt-1">
                    <MemoTypeBadge label={getMemoTemplateLabel(memo)} />
                  </div>
                </button>
                <div className="shrink-0">{getStatusBadge(memo.status)}</div>
              </div>
              <p className="mt-1 truncate text-xs text-slate-500">{memo.ownerName}</p>
              <div className="mt-1 flex items-center justify-end gap-1">
                {memo.status === 'draft' && memo.ownerId === user?.id ? (
                  <Button variant="ghost" size="icon" onClick={() => openDraft(memo)} title="แก้ไข">
                    <Pencil className="h-4 w-4" />
                  </Button>
                ) : null}
                <Button variant="ghost" size="icon" onClick={() => handleDuplicate(memo)} title="Dup เอกสาร">
                  <Copy className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="max-sm:hidden" onClick={() => handlePrint(memo)} title="พิมพ์">
                  <Printer className="h-4 w-4" />
                </Button>
                {memo.status !== 'draft' && (
                  <Button variant="ghost" size="icon" onClick={() => openResendDialog(memo)} title="ส่งเมลซ้ำ">
                    <Mail className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-red-600 hover:text-red-700"
                  onClick={() => handleDeleteMemo(memo.id)}
                  title="ลบ"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                {canExtendDeadline(memo) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-amber-600 hover:text-amber-700"
                    onClick={() => openExtendDialog(memo)}
                    title="ขยายเวลา"
                  >
                    <CalendarClock className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <ListPagination
        page={safePage}
        totalPages={totalPages}
        totalItems={filteredMemos.length}
        onPageChange={setPage}
      />

      {/* Memo Detail Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto p-0 max-sm:left-0 max-sm:top-0 max-sm:flex max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:flex-col max-sm:overflow-hidden max-sm:rounded-none max-sm:border-0">
          <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between z-10 max-sm:shrink-0 max-sm:px-3 max-sm:py-3">
            <DialogTitle className="max-sm:text-base max-sm:pr-6">{selectedMemo?.memoNumber} - {selectedMemo ? getMemoDisplaySubject(selectedMemo) : ''}</DialogTitle>
            <Button variant="ghost" size="icon" onClick={() => setIsDetailOpen(false)}>
              <X className="h-5 w-5" />
            </Button>
          </div>
          {selectedMemo && (() => {
            const detailTemplate = templates.find((t) => t.id === selectedMemo.templateId) || null;
            const detailOwnerUser = allUsers.find((u) => u.id === selectedMemo.ownerId) || null;
            if (!detailTemplate) return <p className="p-6 text-slate-500">ไม่พบเทมเพลต</p>;
            return (
              <div className="p-6 max-sm:flex-1 max-sm:overflow-y-auto max-sm:p-3">
                <div className="max-sm:hidden">
                  <div className="memo-font border-2 border-slate-900">
                    <div className="border-b-2 border-slate-900 py-3 text-center">
                      <h1 className="text-2xl font-bold tracking-[0.3em] text-slate-900">MEMO</h1>
                    </div>
                    <div className="p-6 space-y-0">
                      {orderFieldsWithAttachmentsLast(detailTemplate.fields.filter((f) => f.type !== 'memo_type')).map((field) => (
                        <SectionRenderer
                          key={field.id}
                          field={field}
                          value={selectedMemo.formData?.[field.id]}
                          formData={{ ...(selectedMemo.formData as Record<string, unknown>), memoNumber: selectedMemo.memoNumber }}
                          readonly={true}
                          ownerUser={detailOwnerUser}
                          users={allUsers}
                          typography={detailTemplate.typography}
                          templateFields={detailTemplate.fields}
                          memoId={selectedMemo.id}
                          viewerId={user?.id}
                          viewerRole={user?.role}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <div
                  className="hidden max-sm:block memo-mobile-fit"
                  dangerouslySetInnerHTML={{ __html: detailHtml }}
                />
                <div className="max-sm:hidden">
                  <MemoRemarks memo={selectedMemo} className="mt-4" />
                </div>
              </div>
            );
          })()}
          <div className="sticky bottom-0 bg-white border-t px-6 py-4 flex items-center justify-end max-sm:shrink-0 max-sm:flex-wrap max-sm:px-3 max-sm:py-3">
            <Button variant="outline" onClick={() => setIsDetailOpen(false)} className="max-sm:w-full">ปิด</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Resend Memo Email Dialog */}
      <Dialog
        open={Boolean(resendMemo)}
        onOpenChange={(open) => {
          if (!open) {
            setResendMemo(null);
            setResendSelected(new Set());
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ส่งเมลซ้ำ — {resendMemo?.memoNumber}</DialogTitle>
          </DialogHeader>
          {resendMemo && (() => {
            const recipients = getApprovalRecipients(resendMemo.formData, allUsers);
            const allSelected = recipients.length > 0 && recipients.every((r) => resendSelected.has(r.email));
            const deadlineTime = getDeadlineTime(resendMemo.deadlineAt);
            const deadlinePassed = deadlineTime > 0 && deadlineTime < Date.now();
            const isOpenNow =
              (resendMemo.status === 'new' || resendMemo.status === 'waiting') && !deadlinePassed;
            return (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">เลือกผู้ตรวจสอบ/ผู้อนุมัติที่ต้องการส่งเมลซ้ำ</p>
                {!isOpenNow && (
                  <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Memo นี้{deadlinePassed ? 'เลยกำหนดเวลา' : 'ปิดการอนุมัติ'}แล้ว อีเมลที่ส่งจะเป็นแบบดูอย่างเดียว (ไม่มีปุ่มอนุมัติ)
                    — หากต้องการปุ่มอนุมัติ ให้กด &quot;ขยายเวลา&quot; ก่อน
                  </div>
                )}
                {recipients.length === 0 ? (
                  <p className="py-4 text-center text-sm text-slate-500">ไม่พบรายชื่อผู้ตรวจสอบ/ผู้อนุมัติที่มีอีเมล</p>
                ) : (
                  <>
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded"
                        checked={allSelected}
                        onChange={() => {
                          if (allSelected) setResendSelected(new Set());
                          else setResendSelected(new Set(recipients.map((r) => r.email)));
                        }}
                      />
                      เลือกทั้งหมด ({recipients.length})
                    </label>
                    <div className="max-h-72 space-y-2 overflow-y-auto">
                      {recipients.map((r) => (
                        <label key={r.email} className="flex items-center gap-2 rounded-lg border p-2">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded"
                            checked={resendSelected.has(r.email)}
                            onChange={() => toggleResendRecipient(r.email)}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-800">{r.name}</p>
                            <p className="text-xs text-slate-500">
                              {r.role === 'checker' ? 'ผู้ตรวจสอบ' : 'ผู้อนุมัติ'} · {r.email}
                            </p>
                          </div>
                          {r.signed && <span className="text-xs text-green-600">ดำเนินการแล้ว</span>}
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setResendMemo(null)} disabled={resendSending}>
              ยกเลิก
            </Button>
            <Button onClick={handleResendEmail} disabled={resendSending || resendSelected.size === 0}>
              {resendSending ? 'กำลังส่ง...' : `ส่งเมลซ้ำ (${resendSelected.size})`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Extend Deadline Dialog */}
      <Dialog
        open={Boolean(extendMemo)}
        onOpenChange={(open) => {
          if (!open) closeExtendDialog();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>ขยายเวลา — {extendMemo?.memoNumber}</DialogTitle>
          </DialogHeader>
          {extendMemo && (() => {
            const newDeadline = extendDaysValid
              ? new Date(Date.now() + extendDaysNumber * 86400000)
              : null;
            const statusText = extendMemo.status === 'cancel' ? 'ยกเลิก / เลยเวลา' : 'รออนุมัติ (เลยเวลา)';
            return (
              <div className="space-y-3">
                <div className="rounded-lg border bg-slate-50 p-3 text-sm">
                  <p className="font-medium text-slate-800">{getMemoDisplaySubject(extendMemo)}</p>
                  <p className="mt-1 text-xs text-slate-500">Deadline เดิม: {formatDeadline(extendMemo.deadlineAt)}</p>
                  <p className="text-xs text-slate-500">สถานะ: {statusText}</p>
                </div>
                <div className="space-y-1">
                  <Label>ขยายเวลาอีก (วัน) *</Label>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    step={1}
                    value={extendDays}
                    onChange={(e) => setExtendDays(e.target.value)}
                    placeholder="กรอกจำนวนวัน เช่น 3"
                  />
                  <p className="text-xs text-slate-500">กำหนดได้เอง 1–365 วัน</p>
                </div>
                {newDeadline && (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Deadline ใหม่: {newDeadline.toLocaleString('th-TH')}
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  หลังขยายเวลา Memo จะกลับไปสถานะรออนุมัติ และต้องกด &quot;ส่งเมลซ้ำ&quot; เพื่อแจ้งผู้อนุมัติเอง
                </p>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={closeExtendDialog} disabled={extendSaving}>
              ยกเลิก
            </Button>
            <Button onClick={handleExtendMemo} disabled={extendSaving || !extendDaysValid}>
              {extendSaving ? 'กำลังบันทึก...' : 'ยืนยันขยายเวลา'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Template Picker Dialog */}
      <MemoTemplatePickerDialog
        open={isTemplatePickerOpen}
        templates={templates}
        onOpenChange={setIsTemplatePickerOpen}
        onConfirm={(t) => {
          setSelectedTemplateObj(t);
          setSectionFormData(initFormData(t));
          setEditingDraftId(null);
          setIsTemplatePickerOpen(false);
          setIsCreating(true);
        }}
      />

      {/* Create Memo - Full Page Form */}
      {isCreating && (
        <div className="fixed inset-0 z-50 bg-slate-200 overflow-y-auto">
          <MemoDocumentForm
            templates={templates}
            selectedTemplate={selectedTemplateObj}
            formData={sectionFormData}
            onSelectTemplate={(t) => { setSelectedTemplateObj(t); setSectionFormData(initFormData(t)); }}
            onChange={(fieldId, val) => setSectionFormData({ ...sectionFormData, [fieldId]: val })}
            onSubmit={handleCreateMemo}
            onCancel={() => { setIsCreating(false); setSelectedTemplateObj(null); setSectionFormData({}); setEditingDraftId(null); }}
            onBack={() => {
              const wasDraft = Boolean(editingDraftId);
              setIsCreating(false);
              setSelectedTemplateObj(null);
              setSectionFormData({});
              setEditingDraftId(null);
              if (!wasDraft) setIsTemplatePickerOpen(true);
            }}
            creating={creating}
            creatingAction={creatingAction}
            title={editingDraftId ? 'แก้ไข Memo (แบบร่าง)' : undefined}
            ownerUser={user}
            users={allUsers}
          />
        </div>
      )}
    </div>
  );
}
