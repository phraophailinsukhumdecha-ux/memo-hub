'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { ListPagination } from '@/components/list-pagination';
import { Plus, Printer, Trash2, CheckCircle, Clock, FileText, LogOut, Mail, X, XCircle, Pencil, Copy, Search, HelpCircle, Megaphone } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { subscribeToMemos, approveMemo, rejectMemo, cancelMemo, createMemo, updateMemoDraft, deleteMemos } from '@/lib/memos';
import { subscribeToTemplates } from '@/lib/templates';
import { subscribeToUsers } from '@/lib/users';
import { subscribeToSettings } from '@/lib/settings';
import { printMemo } from '@/lib/memo-pdf';
import { runScheduledJobs } from '@/lib/scheduled-jobs';
import { Memo, MemoTemplate, User, AttachmentSectionConfig, MemoAttachment, GlobalSettings, MemoListButtonSettings } from '@/types';
import { resolveTypography } from '@/lib/typography';
import { isUserNextApprover, hasUserActed, getNextApprovalColumn, canUserActOnMemo, isCheckerColumn, findApprovalGrid } from '@/lib/approval-flow';
import { formatActionDate, formatActionTime } from '@/lib/datetime';
import { getMemoDisplaySubject } from '@/lib/memo-subject';
import { isMemoCcForUser } from '@/lib/memo-cc';
import { buildApprovalGridValue } from '@/lib/approval-grid-build';
import { normalizeDepartmentHeadSelection, getSelectedDepartmentHeadUserIds } from '@/lib/department-heads';
import { buildInitialMemoFormData } from '@/lib/memo-init';
import { MemoDocumentForm } from '@/components/memo-document-form';
import { MemoTemplatePickerDialog } from '@/components/memo-template-picker-dialog';
import { MemoTypeBadge } from '@/components/memo-type-badge';
import { UserManualDialog } from '@/components/user-manual-dialog';
import { AnnouncementDialog } from '@/components/announcement-dialog';

/** Keep one row per memo even if a data source ever returns duplicates. */
function dedupeMemos(list: Memo[]): Memo[] {
  const seen = new Set<string>();
  return list.filter((memo) => {
    if (seen.has(memo.id)) return false;
    seen.add(memo.id);
    return true;
  });
}

export default function HomePage() {
  const { user, logout, isApproveUser, refreshUser } = useAuth();
  const router = useRouter();
  const [memos, setMemos] = useState<Memo[]>([]);
  const [templates, setTemplates] = useState<MemoTemplate[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [memoListSettings, setMemoListSettings] = useState<GlobalSettings | null>(null);
  const [selectedMemo, setSelectedMemo] = useState<Memo | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailHtml, setDetailHtml] = useState('');
  const [activeTab, setActiveTab] = useState('pending');
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [selectedMemos, setSelectedMemos] = useState<Set<string>>(new Set());
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [rejectComment, setRejectComment] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [isApproveDialogOpen, setIsApproveDialogOpen] = useState(false);
  const [approveComment, setApproveComment] = useState('');
  const [approving, setApproving] = useState(false);

  const [isCreating, setIsCreating] = useState(false);
  const [isTemplatePickerOpen, setIsTemplatePickerOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<MemoTemplate | null>(null);
  const [sectionFormData, setSectionFormData] = useState<Record<string, unknown>>({});
  const [creating, setCreating] = useState(false);
  const [creatingAction, setCreatingAction] = useState<'publish' | 'draft'>('publish');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [approverFilter, setApproverFilter] = useState<string | null>(null);
  const [pendingTemplateFilter, setPendingTemplateFilter] = useState('all');
  const [mineTemplateFilter, setMineTemplateFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mineStatusFilter, setMineStatusFilter] = useState('all');
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);
  const [pendingPage, setPendingPage] = useState(1);
  const [minePage, setMinePage] = useState(1);
  const [ccPage, setCcPage] = useState(1);
  const [detailViewOnly, setDetailViewOnly] = useState(false);
  const PAGE_SIZE = 10;
  const [mounted, setMounted] = useState(false);

  const initFormData = (t: MemoTemplate) => buildInitialMemoFormData(t, user);

  useEffect(() => {
    setMounted(true);
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    runScheduledJobs().catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToMemos((data) => setMemos(dedupeMemos(data)));
    return () => unsub();
  }, [user]);

  useEffect(() => {
    const unsub = subscribeToTemplates((data) => setTemplates(data));
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeToUsers((data) => setAllUsers(data));
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = subscribeToSettings((data) => setMemoListSettings(data));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      router.push('/auth/login');
    }
  }, [user, router]);

  useEffect(() => {
    if (!user || memos.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const memoId = params.get('memo');
    const action = params.get('action');
    if (memoId) {
      const memo = memos.find((m) => m.id === memoId || m.memoNumber === memoId);
      if (memo) {
        setSelectedMemo(memo);
        setIsDetailOpen(true);
        fetch(`/api/memo-id-html?id=${memo.id}`)
          .then((res) => res.text())
          .then((text) => setDetailHtml(text))
          .catch(() => setDetailHtml(''));
        if (action === 'approve' && (memo.status === 'waiting' || memo.status === 'new') && canUserActOnMemo(memo, user)) {
          setTimeout(() => handleApprove(memo), 500);
        }
        window.history.replaceState({}, '', '/home');
      }
    }
  }, [user, memos]);

  const detailTemplate = useMemo((): MemoTemplate | null => {
    if (!selectedMemo?.templateId) return null;
    return templates.find((t) => t.id === selectedMemo.templateId) || null;
  }, [selectedMemo, templates]);

  const getUserAction = (memo: Memo): 'approve' | 'reject' | null => {
    if (!user) return null;
    // If it is this user's turn right now (they may already have acted in an
    // earlier column), the memo is still pending for them.
    const next = getNextApprovalColumn(memo.formData);
    if (next) {
      const isMyTurn =
        (next.userId && next.userId === user.id) ||
        (!next.userId && !!next.name && next.name === user.displayName);
      if (isMyTurn) return null;
    }
    const formData = memo.formData as Record<string, unknown> | undefined;
    if (!formData) return null;
    let latest: { index: number; action: 'approve' | 'reject' } | null = null;
    for (const fieldKey of Object.keys(formData)) {
      const fieldValue = formData[fieldKey];
      if (fieldValue && typeof fieldValue === 'object' && !Array.isArray(fieldValue)) {
        for (const colKey of Object.keys(fieldValue as Record<string, unknown>)) {
          if (!colKey.startsWith('col_') || colKey === 'col_0') continue;
          const col = (fieldValue as Record<string, Record<string, string>>)[colKey];
          if ((col?.userId === user.id || col?.name === user.displayName) && col?.action) {
            const index = parseInt(colKey.split('_')[1] || '0', 10);
            if (!latest || index > latest.index) {
              latest = { index, action: col.action as 'approve' | 'reject' };
            }
          }
        }
      }
    }
    return latest?.action ?? null;
  };

  const isAdmin = user?.role === 'admin';

  const pendingMemos = useMemo(() => {
    if (!user) return [];
    return memos.filter((m) => {
      if (m.status === 'draft') return false;
      if (m.status === 'approved' || m.status === 'rejected' || m.status === 'cancel') return false;
      if (m.ownerId === user.id) return false;
      const grid = findApprovalGrid(m.formData);
      if (!grid) return false;
      return Object.values(grid).some((col) => col.name === user.displayName);
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [memos, user]);

  const approverMemos = useMemo(() => {
    if (!user) return [];
    return memos.filter((m) => {
      if (m.status === 'draft') return false;
      if (m.ownerId === user.id) return false;
      const grid = findApprovalGrid(m.formData);
      if (!grid) return false;
      if (!Object.values(grid).some((col) => col.name === user.displayName)) return false;
      // Sequential gating: while a memo is still open, only the approver whose
      // turn it is can see it. The rest of the chain sees it after earlier
      // checkers/approvers have acted (or if they already acted themselves).
      const isOpen = m.status === 'new' || m.status === 'waiting';
      if (isOpen && !isUserNextApprover(m, user) && !hasUserActed(m, user)) return false;
      return true;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [memos, user]);

  const myMemos = useMemo(() => {
    if (!user) return [];
    return memos.filter((m) => m.ownerId === user.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [memos, user]);

  const ccMemos = useMemo(() => {
    if (!user) return [];
    return memos
      .filter((m) => {
        if (m.status === 'draft') return false;
        if (m.ownerId === user.id) return false;
        return isMemoCcForUser(m, user.id);
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [memos, user]);

  if (!mounted || !user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-slate-500">กำลังโหลด...</p>
      </div>
    );
  }

  const pendingCount = approverMemos.filter((m) => getUserAction(m) === null && m.status !== 'approved' && m.status !== 'rejected' && m.status !== 'cancel').length;
  const approvedCount = approverMemos.filter((m) => getUserAction(m) === 'approve').length;
  const rejectedCount = approverMemos.filter((m) => getUserAction(m) === 'reject').length;
  const overdueCount = approverMemos.filter((m) => {
    if (getUserAction(m) !== null) return false;
    if (m.status !== 'waiting' && m.status !== 'new') return false;
    return new Date(m.deadlineAt) < new Date();
  }).length;
  const myCount = myMemos.length;

  const matchesSearch = (m: Memo, q: string) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return (
      m.memoNumber.toLowerCase().includes(needle) ||
      m.id.toLowerCase().includes(needle) ||
      m.title.toLowerCase().includes(needle) ||
      getMemoDisplaySubject(m).toLowerCase().includes(needle) ||
      m.ownerName.toLowerCase().includes(needle)
    );
  };

  const getMemoTemplateLabel = (memo: Memo) =>
    templates.find((t) => t.id === memo.templateId)?.name || memo.templateName || 'Memo';

  const pendingBaseList = (
    approverFilter === 'pending' ? approverMemos.filter((m) => getUserAction(m) === null && m.status !== 'approved' && m.status !== 'rejected' && m.status !== 'cancel') :
    approverFilter === 'approved' ? approverMemos.filter((m) => getUserAction(m) === 'approve') :
    approverFilter === 'rejected' ? approverMemos.filter((m) => getUserAction(m) === 'reject') :
    approverFilter === 'overdue' ? approverMemos.filter((m) => getUserAction(m) === null && (m.status === 'waiting' || m.status === 'new') && new Date(m.deadlineAt) < new Date()) :
    approverMemos
  )
    .filter((m) => pendingTemplateFilter === 'all' || m.templateId === pendingTemplateFilter)
    .filter((m) => matchesSearch(m, searchQuery));

  const mineFilteredList = myMemos
    .filter((m) => mineStatusFilter === 'all' || m.status === mineStatusFilter)
    .filter((m) => mineTemplateFilter === 'all' || m.templateId === mineTemplateFilter)
    .filter((m) => matchesSearch(m, searchQuery));

  const ccFilteredList = ccMemos.filter((m) => matchesSearch(m, searchQuery));

  const pendingTotalPages = Math.max(1, Math.ceil(pendingBaseList.length / PAGE_SIZE));
  const safePendingPage = Math.min(pendingPage, pendingTotalPages);
  const pendingPageItems = pendingBaseList.slice((safePendingPage - 1) * PAGE_SIZE, safePendingPage * PAGE_SIZE);

  const mineTotalPages = Math.max(1, Math.ceil(mineFilteredList.length / PAGE_SIZE));
  const safeMinePage = Math.min(minePage, mineTotalPages);
  const minePageItems = mineFilteredList.slice((safeMinePage - 1) * PAGE_SIZE, safeMinePage * PAGE_SIZE);

  const ccTotalPages = Math.max(1, Math.ceil(ccFilteredList.length / PAGE_SIZE));
  const safeCcPage = Math.min(ccPage, ccTotalPages);
  const ccPageItems = ccFilteredList.slice((safeCcPage - 1) * PAGE_SIZE, safeCcPage * PAGE_SIZE);

  const getApprovalProgress = (memo: Memo) => {
    const grid = findApprovalGrid(memo.formData);
    if (!grid) return { signed: 0, total: 0 };
    let signed = 0;
    let total = 0;
    for (const colKey of Object.keys(grid)) {
      if (colKey.startsWith('col_') && colKey !== 'col_0' && (grid[colKey]?.userId || grid[colKey]?.name)) {
        total++;
        if (grid[colKey]?.signed) signed++;
      }
    }
    return { signed, total };
  };

  const getStatusBadge = (memo: Memo) => {
    if (memo.status === 'draft') return <Badge className="bg-slate-200 text-slate-700 border-slate-300">แบบร่าง</Badge>;
    const isOwner = memo.ownerId === user?.id;

    if (isOwner) {
      if (memo.status === 'approved') return <Badge className="bg-green-100 text-green-700 border-green-200">อนุมัติแล้ว</Badge>;
      if (memo.status === 'rejected') return <Badge className="bg-red-100 text-red-700 border-red-200">ไม่ผ่านการอนุมัติ</Badge>;
      if (memo.status === 'cancel') return <Badge className="bg-slate-100 text-slate-700 border-slate-200">ยกเลิก</Badge>;
      if (new Date(memo.deadlineAt) < new Date()) return <Badge className="bg-orange-100 text-orange-700 border-orange-200">เลยเวลา</Badge>;
      const { signed, total } = getApprovalProgress(memo);
      if (total > 0) return <Badge className="bg-blue-100 text-blue-700 border-blue-200">รออนุมัติ ({signed}/{total})</Badge>;
      return <Badge className="bg-blue-100 text-blue-700 border-blue-200">รออนุมัติ</Badge>;
    }

    const userAction = getUserAction(memo);
    if (userAction === 'approve') {
      if (memo.status === 'rejected') {
        return <Badge className="bg-green-100 text-green-700 border-green-200">อนุมัติแล้ว <span className="ml-1 text-red-500 text-[10px]">⚠ เอกสารไม่ผ่าน</span></Badge>;
      }
      return <Badge className="bg-green-100 text-green-700 border-green-200">อนุมัติแล้ว</Badge>;
    }
    if (userAction === 'reject') {
      return <Badge className="bg-red-100 text-red-700 border-red-200">ถูกปฏิเสธ</Badge>;
    }

    if (memo.status === 'cancel') return <Badge className="bg-slate-100 text-slate-700 border-slate-200">ยกเลิก</Badge>;
    if (new Date(memo.deadlineAt) < new Date()) return <Badge className="bg-orange-100 text-orange-700 border-orange-200">เลยเวลา</Badge>;
    return <Badge className="bg-blue-100 text-blue-700 border-blue-200">รออนุมัติ</Badge>;
  };

  const handleApprove = (memo: Memo) => {
    setSelectedMemo(memo);
    setApproveComment('');
    setIsApproveDialogOpen(true);
  };

  const confirmApprove = async () => {
    if (!selectedMemo || !user) return;
    setApproving(true);
    try {
      await approveMemo(selectedMemo.id, user.id, user.displayName, approveComment.trim() || undefined);
      setIsApproveDialogOpen(false);
      setApproveComment('');
      setIsDetailOpen(false);
      setSelectedMemo(null);
    } catch (e) {
      console.error(e);
      alert('อนุมัติไม่สำเร็จ');
    } finally {
      setApproving(false);
    }
  };

  const handleReject = (memo: Memo) => {
    setSelectedMemo(memo);
    setRejectComment('');
    setIsRejectDialogOpen(true);
  };

  const confirmReject = async () => {
    if (!selectedMemo || !user || !rejectComment.trim()) return;
    setRejecting(true);
    try {
      await rejectMemo(selectedMemo.id, user.id, user.displayName, rejectComment.trim());
      setIsRejectDialogOpen(false);
      setRejectComment('');
      setIsDetailOpen(false);
      setSelectedMemo(null);
    } catch (e) {
      console.error(e);
    } finally {
      setRejecting(false);
    }
  };

    const canDeleteMemo = (memo: Memo): boolean => {
    if (!user) return false;
    if (isAdmin) return true;
    if (memo.ownerId !== user.id) return false;
    if (memo.status === 'draft') return true;
    if (memo.status === 'approved' || memo.status === 'rejected') return false;

    if (Array.isArray(memo.approvals) && memo.approvals.length > 0) return false;
    const progress = getApprovalProgress(memo);
    if (progress.signed > 0) return false;

    if (memo.formData && typeof memo.formData === 'object') {
      const fd = memo.formData as Record<string, unknown>;
      for (const key of Object.keys(fd)) {
        const val = fd[key];
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          const grid = val as Record<string, { signed?: boolean; action?: string }>;
          for (const colKey of Object.keys(grid)) {
            if (colKey.startsWith('col_') && colKey !== 'col_0') {
              const col = grid[colKey];
              if (col && (col.signed || col.action === 'approve' || col.action === 'reject')) {
                return false;
              }
            }
          }
        }
      }
    }

    return true;
  };

  const handleDelete = async (memoId: string) => {
    const target = memos.find((m) => m.id === memoId);
    if (target && !canDeleteMemo(target)) {
      alert('ไม่สามารถลบเอกสารนี้ได้ เนื่องจากมีผู้อนุมัติเริ่มลงนามแล้ว หรือได้รับการอนุมัติ/ปฏิเสธแล้ว (ลบได้เฉพาะผู้ดูแลระบบ)');
      return;
    }
    if (!confirm('คุณต้องการลบ memo นี้ใช่หรือไม่? การลบไม่สามารถย้อนกลับได้')) return;
    try {
      const { deleteMemo } = await import('@/lib/memos');
      await deleteMemo(memoId, user);
    } catch (e) {
      console.error(e);
      alert(e instanceof Error ? e.message : 'ลบไม่สำเร็จ');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedMemos.size === 0) return;
    if (!confirm(`คุณต้องการลบ ${selectedMemos.size} memo ใช่หรือไม่? การลบไม่สามารถย้อนกลับได้`)) return;
    setDeleting(true);
    try {
      await deleteMemos(Array.from(selectedMemos), user);
      setSelectedMemos(new Set());
      setIsSelectMode(false);
    } catch (e) {
      console.error(e);
      alert(e instanceof Error ? e.message : 'ลบไม่สำเร็จ');
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelectMemo = (memoId: string) => {
    setSelectedMemos((prev) => {
      const next = new Set(prev);
      if (next.has(memoId)) {
        next.delete(memoId);
      } else {
        next.add(memoId);
      }
      return next;
    });
  };

  const toggleSelectAll = (items: Memo[]) => {
    const deletable = items.filter(canDeleteMemo);
    if (selectedMemos.size === deletable.length && deletable.length > 0) {
      setSelectedMemos(new Set());
    } else {
      setSelectedMemos(new Set(deletable.map((m) => m.id)));
    }
  };

  const handlePrint = (memo: Memo) => {
    const memoTemplate = templates.find((t) => t.id === memo.templateId) || null;
    const memoOwner = allUsers.find((u) => u.id === memo.ownerId) || null;
    printMemo(memo, memoTemplate, [], memoOwner, allUsers);
  };

  const handleSendEmail = async (memo: Memo) => {
    const grid = findApprovalGrid(memo.formData);
    if (!grid) return alert('ไม่พบข้อมูลผู้อนุมัติ');

    const ownerEmail = allUsers.find((u) => u.id === memo.ownerId)?.email || '';

    // Sequential flow: only the next approver in the chain may receive the
    // action email. Later approvers get theirs after earlier ones act.
    const next = getNextApprovalColumn(memo.formData);
    if (!next) return alert('ไม่มีผู้อนุมัติที่รอดำเนินการในลำดับนี้');

    // The creator may act as a checker, but never receives an approval link
    // for an approver step of their own memo.
    if (next.userId === memo.ownerId && !isCheckerColumn(next)) {
      return alert('ขั้นนี้เป็นขั้นผู้อนุมัติของผู้สร้าง Memo — ไม่สามารถส่งอีเมลอนุมัติให้ตนเองได้');
    }

    const nextUser = next.userId
      ? allUsers.find((u) => u.id === next.userId)
      : allUsers.find((u) => u.displayName === next.name);
    const toEmails: string[] = [];
    if (nextUser?.email && nextUser.email !== ownerEmail) toEmails.push(nextUser.email);

    if (toEmails.length === 0) return alert('ไม่พบอีเมลผู้อนุมัติ (อีเมลซ้ำกับผู้สร้าง memo)');

    try {
      const res = await fetch('/api/send-memo-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memoId: memo.id, toEmails }),
      });
      const data = await res.json();
      if (data.ok) {
        alert(data.message || 'ส่งอีเมลสำเร็จ!');
      } else {
        alert(`${data.code ? `[${data.code}] ` : ''}${data.message || 'ส่งอีเมลไม่สำเร็จ'}`);
      }
    } catch {
      alert('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    }
  };

  const openDetail = async (memo: Memo, viewOnly = false) => {
    setDetailViewOnly(viewOnly);
    setSelectedMemo(memo);
    setIsDetailOpen(true);
    try {
      const res = await fetch(`/api/memo-id-html?id=${memo.id}`);
      const text = await res.text();
      setDetailHtml(text);
    } catch {
      setDetailHtml('');
    }
  };

  const formatDateStr = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleDateString('th-TH', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const formatTimeStr = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  };

  const openDraft = (memo: Memo) => {
    const t = templates.find((tpl) => tpl.id === memo.templateId);
    if (!t) {
      alert('ไม่พบเทมเพลตของ Memo นี้');
      return;
    }
    setSelectedTemplate(t);
    setSectionFormData({ ...memo.formData });
    setEditingDraftId(memo.id);
    setIsCreating(true);
  };

  const handleDuplicate = async (memo: Memo) => {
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

    // Copy attachments so each memo owns its own Drive files.
    const attachmentFields = t.fields.filter((f) => f.type === 'attachment');
    for (const field of attachmentFields) {
      const source = Array.isArray(data[field.id]) ? (data[field.id] as MemoAttachment[]) : [];
      if (source.length === 0) {
        data[field.id] = [];
        continue;
      }
      try {
        const res = await fetch('/api/attachments/copy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: source,
            department: user?.department || '',
            uploadedBy: user?.displayName || '',
          }),
        });
        const result = (await res.json()) as { files?: MemoAttachment[]; error?: string };
        if (res.ok && Array.isArray(result.files) && result.files.length > 0) {
          data[field.id] = result.files;
        } else {
          data[field.id] = [];
          if (result.error) alert(`คัดลอกไฟล์แนบไม่สำเร็จ: ${result.error}`);
        }
      } catch {
        data[field.id] = [];
        alert('คัดลอกไฟล์แนบไม่สำเร็จ กรุณาแนบไฟล์ใหม่');
      }
    }

    setSelectedTemplate(t);
    setSectionFormData(data);
    setEditingDraftId(null);
    setIsCreating(true);
  };

  const handleCreateMemo = async (action: 'publish' | 'draft') => {
    if (!selectedTemplate || !user) return;
    const isDraftSave = action === 'draft';

    if (!isDraftSave) {
      // Validate required fields in form_row
      const formRowField = selectedTemplate.fields.find((f) => f.type === 'form_row');
      if (formRowField) {
        const config = (formRowField.fieldConfig || {}) as { fields?: Array<{ name: string; label: string; required?: boolean }> };
        const fields = config.fields || [];
        const value = (sectionFormData[formRowField.id] as Record<string, string>) || {};
        // Department-head checkboxes are stored at the top level, not inside
        // the form row, and still count as checkers.
        const autoHeadUserIds = getSelectedDepartmentHeadUserIds(
          memoListSettings?.departmentHeads,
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
        if (!attnTo && !auditor && autoHeadUserIds.length === 0 && (selectedTemplate.fixedCheckerIds || []).length === 0) {
          alert('กรุณาเลือก ATTN To หรือ Checked by อย่างน้อย 1 คน');
          return;
        }
      }
    }

    // Validate required attachment sections
    for (const field of selectedTemplate.fields) {
      if (field.type !== 'attachment') continue;
      const cfg = (field.fieldConfig || {}) as AttachmentSectionConfig;
      if (!cfg.required) continue;
      const list = sectionFormData[field.id];
      if (!Array.isArray(list) || list.length === 0) {
        alert(`กรุณาแนบไฟล์ "${field.label}" (จำเป็น)`);
        return;
      }
    }

    setCreating(true);
    setCreatingAction(action);
    try {
      const formData = { ...sectionFormData };

      // Ensure approval grid columns are populated from ATTN TO / Auditor before saving
      const formRowField = selectedTemplate.fields.find((f) => f.type === 'form_row');
      if (formRowField) {
        const formRowData = (formData[formRowField.id] as Record<string, string>) || {};
        const rawAttnTo = formRowData.attnTo;
        const attnToUserIds: string[] = Array.isArray(rawAttnTo) ? rawAttnTo as string[] : (rawAttnTo ? [rawAttnTo] : []);
        const rawAuditor = formRowData.auditor;
        const auditorUserIds: string[] = Array.isArray(rawAuditor) ? rawAuditor as string[] : (rawAuditor ? [rawAuditor] : []);
        const gridField = selectedTemplate.fields.find((f) => f.type === 'approval_grid');
        if (gridField) {
          const existingGrid = (formData[gridField.id] as Record<string, {
            name?: string; userId?: string; signerTitle?: string; colTitle?: string; date?: string; time?: string;
          }>) || {};
          const built = buildApprovalGridValue({
            formData,
            template: selectedTemplate,
            ownerUser: user,
            users: allUsers,
            departmentHeads: memoListSettings?.departmentHeads,
            existingGrid,
          });
          if (user && built.approvers.some((u) => u.id === user.id)) {
            throw new Error(
              'ผู้สร้าง Memo ไม่สามารถเป็นผู้อนุมัติ (ATTN TO) ของ Memo ตนเองได้ — เลือกได้เฉพาะผู้ตรวจสอบ'
            );
          }
          // A memo may not have the same person as both checker and approver.
          // Drafts stay saveable; publishing is what gets blocked.
          const duplicate = built.checkers.find((checker) =>
            built.approvers.some((approver) => approver.id === checker.id)
          );
          if (!isDraftSave && duplicate && !selectedTemplate.allowCheckerApproverOverlap) {
            throw new Error(
              `ผู้ตรวจสอบและผู้อนุมัติต้องไม่เป็นคนเดียวกัน (${duplicate.displayName})`
            );
          }
          // CC users get email only — no grid columns
          formData[gridField.id] = built.grid;
        }
      }

      let memoId: string;
      if (editingDraftId) {
        await updateMemoDraft(editingDraftId, formData, user.id, !isDraftSave);
        memoId = editingDraftId;
      } else {
        memoId = await createMemo(selectedTemplate.id, selectedTemplate.name, formData, user.id, user.displayName, user.department, isDraftSave ? 'draft' : undefined);
      }
      setIsCreating(false);
      setSelectedTemplate(null);
      setSectionFormData({});
      setEditingDraftId(null);

      if (isDraftSave) {
        alert('บันทึกแบบร่างสำเร็จ');
        return;
      }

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
          const formRowField = selectedTemplate.fields.find((f) => f.type === 'form_row');
          if (formRowField) {
            const formRowData = (formData[formRowField.id] as Record<string, string>) || {};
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
              console.log('Email send result:', data);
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
    } catch (e) {
      console.error(e);
      alert('เกิดข้อผิดพลาด: ' + (e instanceof Error ? e.message : 'ไม่ทราบสาเหตุ'));
    } finally {
      setCreating(false);
    }
  };

  const isListButtonEnabled = (key: keyof MemoListButtonSettings) =>
    memoListSettings?.memoListButtons?.[key] !== false;

  const renderMemoList = (items: Memo[], showApprove: boolean, readOnly = false) => (
    <div className="space-y-3">
      {items.length === 0 && (
        <div className="text-center py-12 text-slate-600">
          <FileText className="mx-auto h-10 w-10 mb-3 opacity-50" />
          <p className="text-sm">ไม่มีรายการ</p>
        </div>
      )}
      {!readOnly && isSelectMode && isListButtonEnabled('selectMode') && items.length > 0 && (
        <div className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={items.filter(canDeleteMemo).length > 0 && selectedMemos.size === items.filter(canDeleteMemo).length}
            onChange={() => toggleSelectAll(items)}
            className="h-4 w-4 rounded"
          />
          <span className="text-slate-600">เลือกทั้งหมด ({selectedMemos.size}/{items.filter(canDeleteMemo).length})</span>
          {selectedMemos.size > 0 && (
            <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 ml-auto" onClick={handleBulkDelete} disabled={deleting}>
              <Trash2 className="h-4 w-4 mr-1" />
              {deleting ? 'กำลังลบ...' : `ลบ ${selectedMemos.size} รายการ`}
            </Button>
          )}
        </div>
      )}
      {items.map((memo) => (
        <div key={memo.id} className="flex items-center justify-between border rounded-lg px-4 py-3 hover:bg-slate-50 transition-colors max-sm:flex-col max-sm:items-stretch max-sm:gap-1 max-sm:px-3 max-sm:py-2">
          <div className="flex items-center gap-3 flex-1 min-w-0 max-sm:flex-none">
            {!readOnly && isSelectMode && canDeleteMemo(memo) && (
              <input
                type="checkbox"
                checked={selectedMemos.has(memo.id)}
                onChange={() => toggleSelectMemo(memo.id)}
                className="h-4 w-4 rounded shrink-0"
              />
            )}
            <div className="flex-1 min-w-0 cursor-pointer" onClick={() => (readOnly ? openDetail(memo, true) : memo.status === 'draft' && memo.ownerId === user.id ? openDraft(memo) : openDetail(memo))}>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-sm max-sm:order-1 max-sm:shrink-0">{memo.memoNumber}</span>
                <span className="text-sm text-slate-600 truncate max-sm:order-3 max-sm:w-full max-sm:whitespace-normal max-sm:line-clamp-2">{getMemoDisplaySubject(memo)}</span>
                <div className="max-sm:order-2 max-sm:ml-auto max-sm:shrink-0">{getStatusBadge(memo)}</div>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-600">
                <span>{memo.ownerName}</span>
                <span>{formatDateStr(memo.createdAt)} {formatTimeStr(memo.createdAt)}</span>
                <MemoTypeBadge label={getMemoTemplateLabel(memo)} />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 ml-3 shrink-0 max-sm:ml-0 max-sm:justify-end">
            {readOnly ? (
              isListButtonEnabled('print') ? (
                <Button variant="ghost" size="icon" className="h-8 w-8 max-sm:hidden" onClick={() => handlePrint(memo)} title="พิมพ์">
                  <Printer className="h-4 w-4" />
                </Button>
              ) : null
            ) : memo.status === 'draft' ? (
              <>
                {isListButtonEnabled('edit') && (
                  <Button variant="ghost" size="sm" className="text-slate-700 hover:bg-slate-100" onClick={() => openDraft(memo)}>
                    <Pencil className="h-4 w-4 mr-1" />
                    แก้ไข
                  </Button>
                )}
                {isListButtonEnabled('print') && (
                  <Button variant="ghost" size="icon" className="h-8 w-8 max-sm:hidden" onClick={() => handlePrint(memo)} title="พิมพ์ / พรีวิว">
                    <Printer className="h-4 w-4" />
                  </Button>
                )}
                {isListButtonEnabled('duplicate') && (
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-500 hover:text-blue-700 hover:bg-blue-50" onClick={() => handleDuplicate(memo)} title="Dup เอกสาร">
                    <Copy className="h-4 w-4" />
                  </Button>
                )}
                {isListButtonEnabled('delete') && canDeleteMemo(memo) && (
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => handleDelete(memo.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </>
            ) : (
              <>
            {showApprove && isListButtonEnabled('approve') && canUserActOnMemo(memo, user) && (memo.status === 'waiting' || memo.status === 'new') && isUserNextApprover(memo, user) && new Date(memo.deadlineAt) >= new Date() && (
              <Button variant="ghost" size="sm" className="text-green-600 hover:text-green-700 hover:bg-green-50" onClick={() => handleApprove(memo)} disabled={approving}>
                <CheckCircle className="h-4 w-4 mr-1" />
                อนุมัติ
              </Button>
            )}
            {showApprove && isListButtonEnabled('reject') && canUserActOnMemo(memo, user) && (memo.status === 'waiting' || memo.status === 'new') && isUserNextApprover(memo, user) && new Date(memo.deadlineAt) >= new Date() && (
              <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => handleReject(memo)}>
                <XCircle className="h-4 w-4 mr-1" />
                ปฏิเสธ
              </Button>
            )}
            {isListButtonEnabled('duplicate') && (
              <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50" onClick={() => handleDuplicate(memo)} title="Dup เอกสาร">
                <Copy className="h-4 w-4" />
              </Button>
            )}
            {isListButtonEnabled('sendEmail') && (
              <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50" onClick={() => handleSendEmail(memo)} title="ส่งอีเมล">
                <Mail className="h-4 w-4" />
              </Button>
            )}
            {isListButtonEnabled('print') && (
              <Button variant="ghost" size="icon" className="h-8 w-8 max-sm:hidden" onClick={() => handlePrint(memo)}>
                <Printer className="h-4 w-4" />
              </Button>
            )}
            {isListButtonEnabled('delete') && canDeleteMemo(memo) && (
              <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => handleDelete(memo.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className={`min-h-screen bg-slate-50${isApproveUser ? ' max-sm:pb-20' : ''}`}>
      <div className="bg-white border-b px-6 py-4 flex items-center justify-between max-sm:flex-wrap max-sm:gap-2 max-sm:px-3 max-sm:py-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-sm">M</div>
          <div>
            <h1 className="font-bold text-lg text-slate-900">MemoHub</h1>
            <p className="text-xs text-slate-600">{user?.displayName} ({user?.department || '-'})</p>
          </div>
        </div>
        <div className="flex items-center gap-2 max-sm:gap-1">
          <Button
            variant="outline"
            size="icon"
            className="relative h-9 w-9"
            onClick={() => setIsAnnouncementOpen(true)}
            title="ประกาศ"
          >
            <Megaphone className="h-4 w-4" />
            {memoListSettings?.announcement?.enabled && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
            )}
          </Button>
          {isListButtonEnabled('selectMode') && (
          <Button
            variant={isSelectMode ? 'default' : 'outline'}
            size="sm"
            className={isSelectMode ? 'bg-slate-900 text-white' : 'text-slate-700'}
            onClick={() => { setIsSelectMode(!isSelectMode); setSelectedMemos(new Set()); }}
          >
            {isSelectMode ? 'ยกเลิกเลือก' : 'เลือก'}
          </Button>
          )}
          {isAdmin && (
            <Button variant="outline" size="sm" className="text-slate-700" onClick={() => router.push('/dashboard')}>
              <FileText className="h-4 w-4 mr-1" />
              <span className="max-sm:hidden">Admin</span>
            </Button>
          )}
          <Button variant="outline" size="sm" className="text-slate-700" onClick={() => { logout(); router.push('/auth/login'); }}>
            <LogOut className="h-4 w-4 mr-1" />
            <span className="max-sm:hidden">ออกจากระบบ</span>
          </Button>
        </div>
      </div>

      <div className="p-6 max-sm:p-3">
        <Tabs value={activeTab === 'pending' && !isApproveUser ? 'mine' : activeTab} onValueChange={(v) => { setActiveTab(v); setPendingPage(1); setMinePage(1); setCcPage(1); setSearchQuery(''); }}>
          <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
            <TabsList className="max-sm:w-full max-sm:[&>button]:flex-1">
              {isApproveUser && (
                <TabsTrigger value="pending" className="gap-1.5">
                  <Clock className="h-3.5 w-3.5 max-sm:hidden" />
                  <span className="max-sm:hidden">รายการทั้งหมด</span>
                  <span className="sm:hidden">ทั้งหมด</span>
                  <Badge variant="secondary" className="ml-1 h-5 min-w-[20px] px-1 text-xs max-sm:ml-0 max-sm:h-4 max-sm:min-w-[16px] max-sm:text-[10px]">{approverMemos.length}</Badge>
                </TabsTrigger>
              )}
              <TabsTrigger value="cc" className="gap-1.5">
                <Mail className="h-3.5 w-3.5 max-sm:hidden" />
                <span className="max-sm:hidden">แจ้งเพื่อทราบ (CC)</span>
                <span className="sm:hidden">CC</span>
                <Badge variant="secondary" className="ml-1 h-5 min-w-[20px] px-1 text-xs max-sm:ml-0 max-sm:h-4 max-sm:min-w-[16px] max-sm:text-[10px]">{ccMemos.length}</Badge>
              </TabsTrigger>
              <TabsTrigger value="mine" className="gap-1.5">
                <FileText className="h-3.5 w-3.5 max-sm:hidden" />
                <span className="max-sm:hidden">Memo ของฉัน</span>
                <span className="sm:hidden">ของฉัน</span>
                <Badge variant="secondary" className="ml-1 h-5 min-w-[20px] px-1 text-xs max-sm:ml-0 max-sm:h-4 max-sm:min-w-[16px] max-sm:text-[10px]">{myCount}</Badge>
              </TabsTrigger>
            </TabsList>

            <button
              type="button"
              onClick={() => setIsManualOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 hover:border-blue-400 text-slate-700 hover:text-blue-600 shadow-xs transition-all group cursor-pointer"
              title="คู่มือการใช้งาน"
            >
              <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
                ?
              </div>
              <span className="text-xs font-medium">คู่มือการใช้งาน</span>
            </button>
          </div>

          {isApproveUser && (
            <TabsContent value="pending">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-3 gap-3 flex-wrap">
                  <CardTitle className="text-base">รายการทั้งหมด</CardTitle>
                  <div className="flex items-center gap-3 flex-wrap max-sm:w-full max-sm:flex-col max-sm:items-stretch">
                    <div className="relative max-sm:w-full">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        placeholder="ค้นหา เลขที่/หัวข้อ/ผู้สร้าง..."
                        className="w-64 pl-8 h-8 text-sm max-sm:w-full"
                        value={searchQuery}
                        onChange={(e) => { setSearchQuery(e.target.value); setPendingPage(1); }}
                      />
                    </div>
                    <Select
                      value={pendingTemplateFilter}
                      onValueChange={(v) => { setPendingTemplateFilter(v); setPendingPage(1); }}
                    >
                      <SelectTrigger className="w-56 h-8 text-sm max-sm:w-full" aria-label="กรองตามประเภท Memo">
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
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button onClick={() => { setApproverFilter(approverFilter === 'pending' ? null : 'pending'); setPendingPage(1); }} className={`px-2 py-1 rounded-full transition-colors ${approverFilter === 'pending' ? 'bg-blue-100 ring-2 ring-blue-400 font-semibold' : 'hover:bg-blue-50'}`}>
                        <span className="text-blue-600">รออนุมัติ {pendingCount}</span>
                      </button>
                      <button onClick={() => { setApproverFilter(approverFilter === 'approved' ? null : 'approved'); setPendingPage(1); }} className={`px-2 py-1 rounded-full transition-colors ${approverFilter === 'approved' ? 'bg-green-100 ring-2 ring-green-400 font-semibold' : 'hover:bg-green-50'}`}>
                        <span className="text-green-600">อนุมัติแล้ว {approvedCount}</span>
                      </button>
                      <button onClick={() => { setApproverFilter(approverFilter === 'rejected' ? null : 'rejected'); setPendingPage(1); }} className={`px-2 py-1 rounded-full transition-colors ${approverFilter === 'rejected' ? 'bg-red-100 ring-2 ring-red-400 font-semibold' : 'hover:bg-red-50'}`}>
                        <span className="text-red-600">ถูกปฏิเสธ {rejectedCount}</span>
                      </button>
                      <button onClick={() => { setApproverFilter(approverFilter === 'overdue' ? null : 'overdue'); setPendingPage(1); }} className={`px-2 py-1 rounded-full transition-colors ${approverFilter === 'overdue' ? 'bg-orange-100 ring-2 ring-orange-400 font-semibold' : 'hover:bg-orange-50'}`}>
                        <span className="text-orange-600">เลยเวลา {overdueCount}</span>
                      </button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {renderMemoList(pendingPageItems, true)}
                  <ListPagination
                    page={safePendingPage}
                    totalPages={pendingTotalPages}
                    totalItems={pendingBaseList.length}
                    onPageChange={setPendingPage}
                  />
                </CardContent>
              </Card>
            </TabsContent>
          )}

           <TabsContent value="cc">
             <Card>
               <CardHeader className="flex flex-row items-center justify-between pb-3 gap-3 flex-wrap">
                 <CardTitle className="text-base">เอกสารที่ได้รับ CC</CardTitle>
                 <div className="relative">
                   <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                   <Input
                     placeholder="ค้นหา เลขที่/หัวข้อ/ผู้สร้าง..."
                     className="w-56 pl-8 h-8 text-sm"
                     value={searchQuery}
                     onChange={(e) => { setSearchQuery(e.target.value); setCcPage(1); }}
                   />
                 </div>
               </CardHeader>
               <CardContent>
                 {renderMemoList(ccPageItems, false, true)}
                 <ListPagination
                   page={safeCcPage}
                   totalPages={ccTotalPages}
                   totalItems={ccFilteredList.length}
                   onPageChange={setCcPage}
                 />
               </CardContent>
             </Card>
           </TabsContent>

           <TabsContent value="mine">
             <Card>
               <CardHeader className="flex flex-row items-center justify-between pb-3 gap-3 flex-wrap">
                 <CardTitle className="text-base">Memo ของฉัน</CardTitle>
                 <div className="flex items-center gap-2 flex-wrap">
                   <div className="relative">
                     <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                     <Input
                       placeholder="ค้นหา เลขที่/หัวข้อ/ผู้สร้าง..."
                       className="w-56 pl-8 h-8 text-sm"
                       value={searchQuery}
                       onChange={(e) => { setSearchQuery(e.target.value); setMinePage(1); }}
                     />
                   </div>
                   <Select value={mineStatusFilter} onValueChange={(v) => { setMineStatusFilter(v); setMinePage(1); }}>
                     <SelectTrigger className="w-36 h-8 text-sm max-sm:w-full">
                       <SelectValue placeholder="สถานะ" />
                     </SelectTrigger>
                     <SelectContent>
                       <SelectItem value="all">ทั้งหมด</SelectItem>
                       <SelectItem value="draft">แบบร่าง</SelectItem>
                       <SelectItem value="new">ใหม่</SelectItem>
                       <SelectItem value="waiting">รออนุมัติ</SelectItem>
                       <SelectItem value="approved">อนุมัติแล้ว</SelectItem>
                       <SelectItem value="rejected">ปฏิเสธ</SelectItem>
                     </SelectContent>
                   </Select>
                   <Select
                     value={mineTemplateFilter}
                     onValueChange={(v) => { setMineTemplateFilter(v); setMinePage(1); }}
                   >
                     <SelectTrigger className="w-56 h-8 text-sm max-sm:w-full" aria-label="กรองตามประเภท Memo">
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
                   <Button size="sm" onClick={() => { setEditingDraftId(null); setSelectedTemplate(null); setSectionFormData({}); setIsTemplatePickerOpen(true); }}>
                     <Plus className="h-4 w-4 mr-1" />
                     สร้าง Memo
                  </Button>
                 </div>
               </CardHeader>
               <CardContent>
                 {renderMemoList(minePageItems, false)}
                 <ListPagination
                   page={safeMinePage}
                   totalPages={mineTotalPages}
                   totalItems={mineFilteredList.length}
                   onPageChange={setMinePage}
                 />
               </CardContent>
             </Card>
           </TabsContent>
        </Tabs>
      </div>

      {/* Memo Detail Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto p-0 max-sm:left-0 max-sm:top-0 max-sm:flex max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:flex-col max-sm:overflow-hidden max-sm:rounded-none max-sm:border-0">
          <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between z-10 max-sm:shrink-0 max-sm:px-3 max-sm:py-3">
            <DialogTitle className="max-sm:text-base max-sm:pr-6">{selectedMemo?.memoNumber} - {selectedMemo ? getMemoDisplaySubject(selectedMemo) : ''}</DialogTitle>
            <Button variant="ghost" size="icon" onClick={() => setIsDetailOpen(false)}>
              <X className="h-5 w-5" />
            </Button>
          </div>
          {selectedMemo && detailTemplate && (
              <div className="p-6 max-sm:flex-1 max-sm:overflow-y-auto max-sm:p-3">
                <div
                  className="bg-white relative memo-mobile-fit"
                  dangerouslySetInnerHTML={{ __html: detailHtml }}
                />
              </div>
            )}
          <div className="sticky bottom-0 bg-white border-t px-6 py-4 flex items-center justify-end gap-2 max-sm:shrink-0 max-sm:flex-wrap max-sm:px-3 max-sm:py-3">
            <Button variant="outline" onClick={() => selectedMemo && handlePrint(selectedMemo)} className="max-sm:hidden">
              <Printer className="h-4 w-4 mr-1" />
              พิมพ์
            </Button>
            {!detailViewOnly && selectedMemo && canUserActOnMemo(selectedMemo, user) && (selectedMemo.status === 'waiting' || selectedMemo.status === 'new') && isUserNextApprover(selectedMemo, user) && new Date(selectedMemo.deadlineAt) >= new Date() && (
              <>
                <Button className="bg-green-600 hover:bg-green-700 max-sm:flex-1" onClick={() => handleApprove(selectedMemo)}>
                  <CheckCircle className="h-4 w-4 mr-1" />
                  อนุมัติ
                </Button>
                <Button variant="destructive" onClick={() => handleReject(selectedMemo)} className="max-sm:flex-1">
                  <XCircle className="h-4 w-4 mr-1" />
                  ปฏิเสธ
                </Button>
              </>
            )}
            <Button variant="outline" onClick={() => setIsDetailOpen(false)} className="max-sm:flex-1">ปิด</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Approve Dialog */}
      <Dialog open={isApproveDialogOpen} onOpenChange={setIsApproveDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>อนุมัติ Memo {selectedMemo?.memoNumber}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-slate-600">หมายเหตุประกอบการอนุมัติ (ไม่บังคับ)</p>
            <Textarea
              rows={4}
              value={approveComment}
              onChange={(e) => setApproveComment(e.target.value)}
              placeholder="กรอกหมายเหตุ หรือข้อความเพิ่มเติม (หากมี)..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsApproveDialogOpen(false)} disabled={approving}>
              ยกเลิก
            </Button>
            <Button className="bg-green-600 hover:bg-green-700 text-white" onClick={confirmApprove} disabled={approving}>
              {approving ? 'กำลังดำเนินการ...' : 'ยืนยันอนุมัติ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={isRejectDialogOpen} onOpenChange={setIsRejectDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>ปฏิเสธ Memo {selectedMemo?.memoNumber}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-slate-600">กรุณาระบุเหตุผลในการปฏิเสธ *</p>
            <Textarea
              rows={4}
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
              placeholder="กรอกเหตุผลว่าทำไมถึงไม่อนุมัติ Memo นี้..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRejectDialogOpen(false)} disabled={rejecting}>ยกเลิก</Button>
            <Button variant="destructive" onClick={confirmReject} disabled={!rejectComment.trim() || rejecting}>
              {rejecting ? 'กำลังดำเนินการ...' : 'ยืนยันปฏิเสธ'}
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
          setSelectedTemplate(t);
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
            selectedTemplate={selectedTemplate}
            formData={sectionFormData}
            onSelectTemplate={(t) => { setSelectedTemplate(t); setSectionFormData(initFormData(t)); }}
            onChange={(fieldId, val) => setSectionFormData({ ...sectionFormData, [fieldId]: val })}
            onSubmit={handleCreateMemo}
            onCancel={() => { setIsCreating(false); setSelectedTemplate(null); setSectionFormData({}); setEditingDraftId(null); }}
            onBack={() => {
              const wasDraft = Boolean(editingDraftId);
              setIsCreating(false);
              setSelectedTemplate(null);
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

      {/* User Manual Dialog */}
      <UserManualDialog
        open={isManualOpen}
        onOpenChange={setIsManualOpen}
        isApprover={isApproveUser}
      />
      <AnnouncementDialog open={isAnnouncementOpen} onOpenChange={setIsAnnouncementOpen} />
      {/* Mobile bottom navigation (approvers) */}
      {isApproveUser && (
        <nav className="sm:hidden fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-3">
            <button
              type="button"
              onClick={() => { setActiveTab('pending'); setApproverFilter(null); setPendingPage(1); }}
              className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] ${activeTab === 'pending' && !approverFilter ? 'text-slate-900 font-semibold' : 'text-slate-500'}`}
            >
              <FileText className="h-5 w-5" />
              ทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('pending'); setApproverFilter('pending'); setPendingPage(1); }}
              className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] ${activeTab === 'pending' && approverFilter === 'pending' ? 'text-slate-900 font-semibold' : 'text-slate-500'}`}
            >
              <span className="relative">
                <Clock className="h-5 w-5" />
                {pendingCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 inline-flex min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-4 text-white">
                    {pendingCount}
                  </span>
                )}
              </span>
              รออนุมัติ
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('pending'); setApproverFilter('approved'); setPendingPage(1); }}
              className={`flex flex-col items-center gap-0.5 py-1.5 text-[11px] ${activeTab === 'pending' && approverFilter === 'approved' ? 'text-slate-900 font-semibold' : 'text-slate-500'}`}
            >
              <CheckCircle className="h-5 w-5" />
              อนุมัติแล้ว
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
