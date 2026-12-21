'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useDashboardTitle } from '@/app/dashboard/layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Plus, Save, Trash2, Mail, Clock, FileText, Users, Send, Loader2, CheckCircle, XCircle, Copy, ChevronLeft, ChevronUp, ChevronDown, Settings, Activity, Settings2, Pencil, WifiOff, RefreshCw, FileSpreadsheet, HelpCircle, Eye, Paperclip, FolderPlus, ListChecks, Search, Megaphone } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { getSettings, saveSettings } from '@/lib/settings';
import { subscribeToTemplates, createTemplate, updateTemplate, deleteTemplate, duplicateTemplate } from '@/lib/templates';
import { subscribeToUsers, createUser, updateUser, deleteUser } from '@/lib/users';
import { subscribeToSyslogs } from '@/lib/syslogs';
import { logSettingUpdated } from '@/lib/event-logs';
import { GlobalSettings, MemoTemplate, User, MemoField, MemoFieldType, Syslog, SheetImportConfig, DriveConnectionSettings, MemoListButtonSettings, DepartmentHeadRule } from '@/types';
import { SectionConfigEditor, SECTION_TYPES, TypographyEditor } from '@/components/section-editors';
import { ImportSheetDialog, ImportUserRow } from '@/components/import-sheet-dialog';
import { SectionRenderer } from '@/components/memo-sections';
import { MemoTypography } from '@/types';
import { DEFAULT_APPROVER_MANUAL, DEFAULT_CREATOR_MANUAL } from '@/lib/default-manual';
import { ManualContentRenderer } from '@/components/user-manual-dialog';
import { isUserOnline } from '@/lib/presence';
import { formatRelativeTime } from '@/utils/cn';
import { EMAIL_VARIABLES, DEFAULT_CC_SUBJECT, DEFAULT_CC_BODY, DEFAULT_APPROVER_SUBJECT, DEFAULT_APPROVER_BODY, DEFAULT_OWNER_SUBJECT, DEFAULT_OWNER_BODY, DEFAULT_URGENT_SUBJECT_PREFIX, DEFAULT_URGENT_FOOTER } from '@/lib/email-variables';
import { formatThaiDate, formatActionTime } from '@/lib/datetime';

const MEMO_LIST_BUTTONS: Array<{ key: keyof MemoListButtonSettings; label: string; description: string }> = [
  { key: 'edit', label: 'แก้ไข (ฉบับร่าง)', description: 'ปุ่มแก้ไข Memo ที่ยังเป็นแบบร่าง' },
  { key: 'print', label: 'พิมพ์ / พรีวิว', description: 'ปุ่มเปิดหน้าพิมพ์เอกสาร' },
  { key: 'duplicate', label: 'Duplicate', description: 'ปุ่มคัดลอก Memo เป็นรายการใหม่' },
  { key: 'sendEmail', label: 'ส่งอีเมล', description: 'ปุ่มส่งอีเมลแจ้งผู้อนุมัติ' },
  { key: 'delete', label: 'ลบ', description: 'ปุ่มลบ Memo (ตามสิทธิ์ของผู้ใช้)' },
  { key: 'selectMode', label: 'โหมดเลือก / ลบหลายรายการ', description: 'ปุ่มเลือกหลายรายการเพื่อลบทีเดียว' },
  { key: 'approve', label: 'อนุมัติ (หน้าผู้อนุมัติ)', description: 'ปุ่มอนุมัติในรายการ "รออนุมัติ"' },
  { key: 'reject', label: 'ปฏิเสธ (หน้าผู้อนุมัติ)', description: 'ปุ่มปฏิเสธในรายการ "รออนุมัติ"' },
];

/** Shared variable list — every email card can use every variable. */
function EmailVariableHint() {
  return (
    <div className="flex flex-wrap gap-1.5">
      {EMAIL_VARIABLES.map((variable) => (
        <code
          key={variable.key}
          title={variable.label}
          className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700"
        >
          {`{${variable.key}}`}
        </code>
      ))}
    </div>
  );
}

const SETTINGS_SECTIONS = [
  { value: 'syslog', label: 'Syslog' },
  { value: 'users', label: 'ผู้ใช้' },
  { value: 'department-heads', label: 'หัวหน้าแผนก' },
  { value: 'announcement', label: 'ประกาศ' },
  { value: 'master-data', label: 'ข้อมูลหลัก' },
  { value: 'smtp', label: 'ตั้งค่าอีเมล' },
  { value: 'email-format', label: 'เนื้อหาอีเมล' },
  { value: 'templates', label: 'เทมเพลต' },
  { value: 'deadline', label: 'Deadline' },
  { value: 'manual', label: 'คู่มือการใช้งาน' },
  { value: 'drive', label: 'ไฟล์แนบ / Drive' },
  { value: 'memo-list', label: 'หน้า My Memo' },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const { setTitle } = useDashboardTitle();
  const [settings, setSettings] = useState<GlobalSettings>({
    smtp: { host: '', port: 587, secure: false, user: '', password: '', fromEmail: '', fromName: 'MemoHub' },
    deadlineDays: 7,
    positionOptions: ['CEO', 'หัวหน้าแผนก', 'ซัพพลายเออร์', 'ลูกค้า', 'ร้านค้า'],
    departmentOptions: ['ไอที', 'บัญชี', 'เซล'],
  });
  const [templates, setTemplates] = useState<MemoTemplate[]>([]);
  const [activeTemplateSettingsId, setActiveTemplateSettingsId] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [saving, setSaving] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userPositionFilter, setUserPositionFilter] = useState('all');
  const [userDepartmentFilter, setUserDepartmentFilter] = useState('all');
  const [positionSearch, setPositionSearch] = useState('');
  const [departmentSearch, setDepartmentSearch] = useState('');
  const [clientSpecificSearch, setClientSpecificSearch] = useState('');
  const [vendorSpecificSearch, setVendorSpecificSearch] = useState('');
  const [dfInternalSearch, setDfInternalSearch] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
  const [selectedPositions, setSelectedPositions] = useState<Set<string>>(new Set());
  const [selectedDepartments, setSelectedDepartments] = useState<Set<string>>(new Set());
  const [selectedClientSpecific, setSelectedClientSpecific] = useState<Set<string>>(new Set());
  const [selectedVendorSpecific, setSelectedVendorSpecific] = useState<Set<string>>(new Set());
  const [selectedDfInternal, setSelectedDfInternal] = useState<Set<string>>(new Set());

  // Template dialog (name + description only)
  const [isTemplateDialogOpen, setIsTemplateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<MemoTemplate | null>(null);
  const [templateForm, setTemplateForm] = useState({ name: '', description: '', allowCheckerApproverOverlap: false });
  const [templateSaving, setTemplateSaving] = useState(false);
  const [templateError, setTemplateError] = useState('');

  // Section management view
  const [editingSectionsFor, setEditingSectionsFor] = useState<MemoTemplate | null>(null);
  const [sectionFields, setSectionFields] = useState<MemoField[]>([]);
  const [sectionSaving, setSectionSaving] = useState(false);
  const [editingSectionIndex, setEditingSectionIndex] = useState<number | null>(null);

  // User dialog
  const [isUserDialogOpen, setIsUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    email: '',
    displayName: '',
    role: 'user' as User['role'],
    department: '',
    position: '',
    isApprover: false,
  });

  // Test email dialog
  const [isTestEmailDialogOpen, setIsTestEmailDialogOpen] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{ success: boolean; error?: string; code?: string } | null>(null);

  // Server status
  const [serverStatus, setServerStatus] = useState('');

  // Syslog state
  const [syslogs, setSyslogs] = useState<Syslog[]>([]);
  const [syslogLevel, setSyslogLevel] = useState('all');
  const [syslogCategory, setSyslogCategory] = useState('all');
  const [syslogSearch, setSyslogSearch] = useState('');
  const [syslogClearing, setSyslogClearing] = useState(false);
  const [settingsTab, setSettingsTab] = useState('syslog');

  // Master data state
  const [deptHeadRules, setDeptHeadRules] = useState<DepartmentHeadRule[]>([]);
  const [deptHeadSearch, setDeptHeadSearch] = useState<Record<string, string>>({});
  const [showAllDepartments, setShowAllDepartments] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [isNewItemDialogOpen, setIsNewItemDialogOpen] = useState(false);
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);
  const [newItemField, setNewItemField] = useState<'position' | 'department' | 'clientSpecific' | 'vendorSpecific' | 'dfInternalAffairs'>('position');
  const [newItemValue, setNewItemValue] = useState('');
  const [newItemError, setNewItemError] = useState('');
  const [isUserImportDialogOpen, setIsUserImportDialogOpen] = useState(false);

  const userPositionOptions = useMemo(
    () =>
      Array.from(new Set(users.map((u) => (u.position || '').trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'th')
      ),
    [users]
  );
  const userDepartmentOptions = useMemo(
    () =>
      Array.from(new Set(users.map((u) => (u.department || '').trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'th')
      ),
    [users]
  );
  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    return users
      .filter((u) => {
        const position = (u.position || '').trim();
        const department = (u.department || '').trim();
        if (userPositionFilter !== 'all' && position !== userPositionFilter) return false;
        if (userDepartmentFilter !== 'all' && department !== userDepartmentFilter) return false;
        if (!query) return true;
        return (
          (u.username || '').toLowerCase().includes(query) ||
          (u.displayName || '').toLowerCase().includes(query) ||
          (u.email || '').toLowerCase().includes(query)
        );
      })
      .sort((a, b) =>
        (a.username || '').localeCompare(b.username || '', 'en', { numeric: true })
      );
  }, [users, userSearch, userPositionFilter, userDepartmentFilter]);

  useEffect(() => { setTitle('การตั้งค่า'); }, [setTitle]);

  const settingsLoadedRef = React.useRef(false);
  useEffect(() => {
    const loadData = async () => {
      const s = await getSettings();
      setSettings(s);
      setDeptHeadRules(s.departmentHeads || []);
      if (s?.userManual?.approverManual) setApproverManualText(s.userManual.approverManual);
      if (s?.userManual?.creatorManual) setCreatorManualText(s.userManual.creatorManual);
      settingsLoadedRef.current = true;
    };
    loadData();

    const unsubTemplates = subscribeToTemplates(setTemplates);
    const unsubUsers = subscribeToUsers(setUsers);

    return () => {
      unsubTemplates();
      unsubUsers();
    };
  }, []);

  // Keep the selected template valid when templates load or change.
  useEffect(() => {
    if (templates.length === 0) return;
    if (!activeTemplateSettingsId || !templates.some((t) => t.id === activeTemplateSettingsId)) {
      const preferred = templates.find((t) => t.id === 'tpl_purchasing') || templates[0];
      setActiveTemplateSettingsId(preferred.id);
    }
  }, [templates, activeTemplateSettingsId]);

  const selectedSettingsTemplateId =
    activeTemplateSettingsId ||
    templates.find((t) => t.id === 'tpl_purchasing')?.id ||
    templates[0]?.id ||
    '';

  // Syslog: realtime subscription honouring the filters.
  useEffect(() => {
    const unsub = subscribeToSyslogs(setSyslogs, {
      level: syslogLevel,
      category: syslogCategory,
      search: syslogSearch,
    }, 200);
    return () => unsub();
  }, [syslogLevel, syslogCategory, syslogSearch]);

  const seededRef = React.useRef(false);
  useEffect(() => {
    if (seededRef.current || templates.length === 0 || !settings || !settingsLoadedRef.current) return;
    const tpl = templates.find((t) => t.id === 'tpl_purchasing') || templates[0];
    if (!tpl) { seededRef.current = true; return; }
    const formRow = (tpl.fields || []).find((f) => f.type === 'form_row');
    if (!formRow) { seededRef.current = true; return; }
    const config = (formRow.fieldConfig || {}) as { fields?: Array<{ name: string; options?: string[] }> };
    const fields = config.fields || [];
    const getClient = fields.find((f) => f.name === 'clientSpecific')?.options || [];
    const getVendor = fields.find((f) => f.name === 'vendorSpecific')?.options || [];
    const getDf = fields.find((f) => f.name === 'dfInternalAffairs')?.options || [];
    const needClient = (settings.clientSpecificOptions || []).length === 0 && getClient.length > 0;
    const needVendor = (settings.vendorSpecificOptions || []).length === 0 && getVendor.length > 0;
    const needDf = (settings.dfInternalAffairsOptions || []).length === 0 && getDf.length > 0;
    if (needClient || needVendor || needDf) {
      const patch: Record<string, unknown> = {};
      if (needClient) patch.clientSpecificOptions = getClient;
      if (needVendor) patch.vendorSpecificOptions = getVendor;
      if (needDf) patch.dfInternalAffairsOptions = getDf;
      saveSettings(patch, 'system').then(() => {
        setSettings((prev) => prev ? { ...prev, ...patch } as typeof prev : prev);
      }).catch(() => {});
    }
    seededRef.current = true;
  }, [templates, settings]);

  const updateDeptHeadRule = (index: number, patch: Partial<DepartmentHeadRule>) => {
    setDeptHeadRules((prev) => prev.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  };

  const moveDeptHeadRule = (index: number, direction: -1 | 1) => {
    setDeptHeadRules((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const addDeptHeadRule = (department?: string) => {
    const used = new Set(deptHeadRules.map((rule) => rule.department));
    const target = department || (settings.departmentOptions || []).find((dept) => !used.has(dept));
    if (!target) {
      alert('แผนกทั้งหมดถูกตั้งค่าไว้แล้ว');
      return;
    }
    if (used.has(target)) {
      alert('แผนกนี้ถูกตั้งค่าไว้แล้ว');
      return;
    }
    setDeptHeadRules((prev) => [
      ...prev,
      {
        id: `dept-${Date.now()}`,
        department: target,
        label: target,
        userIds: [],
        enabled: true,
      },
    ]);
  };

  const removeDeptHeadRule = (id: string) => {
    setDeptHeadRules((prev) => prev.filter((rule) => rule.id !== id));
  };

  const toggleDeptHeadUser = (index: number, userId: string) => {
    setDeptHeadRules((prev) =>
      prev.map((rule, i) => {
        if (i !== index) return rule;
        return {
          ...rule,
          userIds: rule.userIds.includes(userId)
            ? rule.userIds.filter((id) => id !== userId)
            : [...rule.userIds, userId],
        };
      })
    );
  };

  const updateAnnouncement = (patch: Partial<NonNullable<GlobalSettings['announcement']>>) => {
    setSettings((prev) => ({
      ...prev,
      announcement: {
        title: '',
        content: '',
        date: '',
        enabled: false,
        ...(prev.announcement || {}),
        ...patch,
      },
    }));
  };

  const handleSaveAnnouncement = async () => {
    if (!user) return;
    const announcement = settings.announcement || { title: '', content: '', date: '', enabled: false };
    if (announcement.enabled && (!announcement.title.trim() || !announcement.content.trim())) {
      alert('กรุณากรอกหัวข้อและเนื้อหาก่อนเปิดประกาศ');
      return;
    }
    setSaving(true);
    try {
      await saveSettings({ announcement }, user.id);
      alert('บันทึกประกาศสำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDepartmentHeads = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await saveSettings({ departmentHeads: deptHeadRules }, user.id);
      setSettings((prev) => ({ ...prev, departmentHeads: deptHeadRules }));
      alert('บันทึกการตั้งค่าหัวหน้าแผนกสำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const updateEmailFormatField = (key: string, value: string) => {
    setSettings((prev) => ({
      ...prev,
      emailFormat: {
        subject: prev.emailFormat?.subject || '',
        body: prev.emailFormat?.body || '',
        ...(prev.emailFormat || {}),
        [key]: value,
      } as GlobalSettings['emailFormat'],
    }));
  };

  const handleSaveSMTP = async () => {
    if (!settings || !user) return;
    setSaving(true);
    try {
      const oldSettings = await getSettings();
      await saveSettings({ smtp: settings.smtp }, user.id);
      await logSettingUpdated(user.id, user.displayName, 'SMTP', oldSettings.smtp, settings.smtp);
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    if (!settings || !testEmailTo) return;

    const smtp = settings.smtp;
    if (!smtp.host || !smtp.user || !smtp.password) {
      setTestEmailResult({ success: false, error: 'กรุณากรอกข้อมูล SMTP (Host / Username / Password) ให้ครบก่อน', code: 'EVALIDATE' });
      return;
    }

    setTestEmailSending(true);
    setTestEmailResult(null);
    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: { smtp }, updatedBy: user?.id || 'system' }),
      });
      const res = await fetch('/api/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smtp, to: testEmailTo }),
      });
      const data = await res.json();
      setTestEmailResult({ success: data.ok, error: data.message, code: data.code });
    } catch {
      setTestEmailResult({ success: false, error: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', code: 'EUNKNOWN' });
    } finally {
      setTestEmailSending(false);
    }
  };

  const handleCheckServer = async () => {
    setServerStatus('ตรวจสอบ...');
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      if (data.ok) {
        setServerStatus('เชื่อมต่อ server สำเร็จ — พร้อมส่งอีเมล');
      } else {
        setServerStatus('Server ตอบกลับไม่ปกติ');
      }
    } catch {
      setServerStatus('ไม่สามารถเชื่อมต่อ server ได้ — ตรวจสอบว่า API ทำงานปกติ');
    }
  };

  const handleSaveEmailFormat = async () => {
    if (!settings || !user) return;
    setSaving(true);
    try {
      const oldSettings = await getSettings();
      await saveSettings({ emailFormat: settings.emailFormat }, user.id);
      await logSettingUpdated(user.id, user.displayName, 'EmailFormat', oldSettings.emailFormat, settings.emailFormat);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDeadline = async () => {
    if (!settings || !user) return;
    setSaving(true);
    try {
      const oldSettings = await getSettings();
      await saveSettings({ deadlineDays: settings.deadlineDays }, user.id);
      await logSettingUpdated(user.id, user.displayName, 'Deadline', oldSettings.deadlineDays, settings.deadlineDays);
    } finally {
      setSaving(false);
    }
  };

  // User manual state & handlers
  const [approverManualText, setApproverManualText] = useState(DEFAULT_APPROVER_MANUAL);
  const [creatorManualText, setCreatorManualText] = useState(DEFAULT_CREATOR_MANUAL);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualSaveSuccess, setManualSaveSuccess] = useState(false);
  const [activeManualEditTab, setActiveManualEditTab] = useState<'approver' | 'creator'>('approver');
  const [showManualPreview, setShowManualPreview] = useState(false);

  const handleSaveManual = async () => {
    if (!settings || !user) return;
    setManualSaving(true);
    try {
      const manualData = {
        approverManual: approverManualText,
        creatorManual: creatorManualText,
        updatedAt: new Date(),
        updatedBy: user.displayName || user.username,
      };
      await saveSettings({ userManual: manualData }, user.id);
      await logSettingUpdated(user.id, user.displayName, 'UserManual', 'Updated manual', 'Updated');
      setSettings((prev) => prev ? { ...prev, userManual: manualData } : prev);
      setManualSaveSuccess(true);
      setTimeout(() => setManualSaveSuccess(false), 3000);
    } finally {
      setManualSaving(false);
    }
  };

  const handleResetManualToDefault = (type: 'approver' | 'creator') => {
    if (type === 'approver') {
      setApproverManualText(DEFAULT_APPROVER_MANUAL);
    } else {
      setCreatorManualText(DEFAULT_CREATOR_MANUAL);
    }
  };

  // Google Drive attachment settings
  const [driveStatus, setDriveStatus] = useState<{
    ok: boolean;
    rootFolderName?: string;
    rootFolderId?: string;
    clientEmail?: string;
    projectId?: string;
    folderCount?: number;
    configSource?: 'settings' | 'env';
    error?: string;
  } | null>(null);
  const [driveChecking, setDriveChecking] = useState(false);
  const [newDriveDepartment, setNewDriveDepartment] = useState('');
  const [newDriveFolderName, setNewDriveFolderName] = useState('');
  const [driveFolderSaving, setDriveFolderSaving] = useState(false);
  const [driveFolderError, setDriveFolderError] = useState('');
  const driveFolders = settings?.driveFolders || [];

  // Google Drive connection form (saved in Firestore, no code/.env edits needed)
  const [driveSaving, setDriveSaving] = useState(false);
  const [driveSaveMessage, setDriveSaveMessage] = useState('');

  const updateDriveConfig = (patch: Partial<DriveConnectionSettings>) => {
    setSettings((prev) => ({
      ...prev,
      driveConfig: { ...(prev.driveConfig || {}), ...patch },
    }));
  };

  const handleCheckDrive = async () => {
    setDriveChecking(true);
    try {
      const res = await fetch('/api/drive/status');
      const data = await res.json();
      setDriveStatus(data);
    } catch {
      setDriveStatus({ ok: false, error: 'เชื่อมต่อ Google Drive ไม่สำเร็จ' });
    } finally {
      setDriveChecking(false);
    }
  };

  const handleSaveDriveConfig = async () => {
    if (!user) return;
    setDriveSaving(true);
    setDriveSaveMessage('');
    try {
      const driveConfig = settings.driveConfig || {};
      const enabled = driveConfig.enabled !== false;
      if (enabled) {
        const privateKey = (driveConfig.privateKey || '').trim();
        const email = (driveConfig.serviceAccountEmail || '').trim();
        const isJson = privateKey.startsWith('{');
        if (!privateKey) {
          setDriveSaveMessage('กรุณาวาง Service Account JSON หรือ Private Key');
          return;
        }
        if (!isJson && !email) {
          setDriveSaveMessage('กรุณากรอก Service Account Email (หรือวาง JSON ทั้งไฟล์)');
          return;
        }
        if (!(driveConfig.rootFolderId || '').trim()) {
          setDriveSaveMessage('กรุณากรอก Root Folder ID / Shared Drive ID');
          return;
        }
      }
      await saveSettings({ driveConfig }, user.id);
      await logSettingUpdated(user.id, user.displayName, 'DriveConfig', 'updated', 'updated');
      setDriveSaveMessage('บันทึกการตั้งค่าสำเร็จ');
      await handleCheckDrive();
    } catch {
      setDriveSaveMessage('บันทึกไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setDriveSaving(false);
    }
  };

  const handleSaveMemoListButtons = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const oldSettings = await getSettings();
      await saveSettings({ memoListButtons: settings.memoListButtons || {} }, user.id);
      await logSettingUpdated(user.id, user.displayName, 'MemoListButtons', oldSettings.memoListButtons, settings.memoListButtons);
    } finally {
      setSaving(false);
    }
  };

  const handleClearOldSyslogs = async () => {
    if (!confirm('ต้องการลบ Syslog ที่เก่ากว่า 30 วัน ใช่หรือไม่?')) return;
    setSyslogClearing(true);
    try {
      const res = await fetch('/api/syslogs?olderThanDays=30', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'ลบ Syslog ไม่สำเร็จ');
      } else {
        alert(`ลบ Syslog เก่าแล้ว ${data.deleted} รายการ`);
      }
    } catch {
      alert('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setSyslogClearing(false);
    }
  };

  const handleCreateDriveFolder = async () => {
    if (!user) return;
    if (!newDriveDepartment) {
      setDriveFolderError('กรุณาเลือกแผนก');
      return;
    }
    const name = newDriveFolderName.trim() || newDriveDepartment;
    if (driveFolders.some((f) => f.department === newDriveDepartment)) {
      setDriveFolderError('แผนกนี้มีโฟลเดอร์อยู่แล้ว');
      return;
    }
    setDriveFolderSaving(true);
    setDriveFolderError('');
    try {
      const res = await fetch('/api/drive/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ department: newDriveDepartment, name }),
      });
      const data = await res.json();
      if (!res.ok || !data.folder) {
        setDriveFolderError(data.error || 'สร้างโฟลเดอร์ไม่สำเร็จ');
        return;
      }
      const nextFolders = [...driveFolders, data.folder];
      await saveSettings({ driveFolders: nextFolders }, user.id);
      setSettings((prev) => (prev ? { ...prev, driveFolders: nextFolders } : prev));
      setNewDriveFolderName('');
      setNewDriveDepartment('');
      handleCheckDrive();
    } catch {
      setDriveFolderError('สร้างโฟลเดอร์ไม่สำเร็จ');
    } finally {
      setDriveFolderSaving(false);
    }
  };

  const handleRemoveDriveFolder = async (id: string) => {
    if (!user) return;
    if (!confirm('ลบการผูกโฟลเดอร์นี้? (ไฟล์บน Drive จะไม่ถูกลบ)')) return;
    const nextFolders = driveFolders.filter((f) => f.id !== id);
    await saveSettings({ driveFolders: nextFolders }, user.id);
    setSettings((prev) => (prev ? { ...prev, driveFolders: nextFolders } : prev));
  };

  // Form field editing state
  const [editingFieldTemplateId, setEditingFieldTemplateId] = useState<string | null>(null);
  const [editingFormFields, setEditingFormFields] = useState<Array<{ name: string; label: string; type: string; options?: string[]; placeholder?: string; description?: string; required?: boolean; width?: 'full' | 'half'; inputType?: 'text' | 'dropdown'; placement?: 'fields' | 'content' | 'approval'; prefillToday?: boolean }>>([]);
  const [editingFormRowTypo, setEditingFormRowTypo] = useState<MemoTypography>({});
  const [fieldSaving, setFieldSaving] = useState(false);

  const handleEditFormFields = (template: MemoTemplate) => {
    const formRow = (template.fields || []).find((f) => f.type === 'form_row');
    const config = (formRow?.fieldConfig || {}) as { fields?: Array<{ name: string; label: string; type: string; options?: string[] | string; placeholder?: string; description?: string }> };
    const rawFields = config.fields || [];
    const normalized = rawFields.map((f) => ({
      ...f,
      inputType: (f as Record<string, unknown>).inputType as 'text' | 'dropdown' | undefined,
      options: Array.isArray(f.options) ? f.options : typeof f.options === 'string' ? f.options.split(',').map((s) => s.trim()).filter(Boolean) : [],
    }));
    setEditingFormFields(normalized);
    setEditingFormRowTypo({ ...(formRow?.typography || {}) });
    setEditingFieldTemplateId(template.id);
  };

  const handleSaveFormFields = async () => {
    if (!editingFieldTemplateId) return;
    setFieldSaving(true);
    try {
      const template = templates.find((t) => t.id === editingFieldTemplateId);
      if (!template) return;
      const fields = template.fields ? JSON.parse(JSON.stringify(template.fields)) : [];
      const formRowIndex = fields.findIndex((f: MemoField) => f.type === 'form_row');
      if (formRowIndex >= 0) {
        fields[formRowIndex].fieldConfig = { fields: editingFormFields };
        fields[formRowIndex].typography = editingFormRowTypo;
      } else {
        fields.push({
          id: 'form_row_1',
          name: 'form_data',
          label: 'ฟอร์ม',
          type: 'form_row',
          required: false,
          fieldConfig: { fields: editingFormFields },
        });
      }
      await updateTemplate(editingFieldTemplateId, { fields });
      setEditingFieldTemplateId(null);
    } finally {
      setFieldSaving(false);
    }
  };

  const addFormField = () => {
    setEditingFormFields([...editingFormFields, { name: `field_${Date.now()}`, label: '', type: 'text', options: [] }]);
  };

  const updateFormField = (index: number, updates: Partial<{ name: string; label: string; type: string; options?: string[]; placeholder?: string; description?: string; required?: boolean; width?: 'full' | 'half'; inputType?: 'text' | 'dropdown'; placement?: 'fields' | 'content' | 'approval'; prefillToday?: boolean }>) => {
    const updated = [...editingFormFields];
    updated[index] = { ...updated[index], ...updates };
    setEditingFormFields(updated);
  };

  const removeFormField = (index: number) => {
    setEditingFormFields(editingFormFields.filter((_, i) => i !== index));
  };

  const moveFormFieldUp = (index: number) => {
    if (index === 0) return;
    const updated = [...editingFormFields];
    [updated[index - 1], updated[index]] = [updated[index], updated[index - 1]];
    setEditingFormFields(updated);
  };

  const moveFormFieldDown = (index: number) => {
    if (index >= editingFormFields.length - 1) return;
    const updated = [...editingFormFields];
    [updated[index], updated[index + 1]] = [updated[index + 1], updated[index]];
    setEditingFormFields(updated);
  };

  // Company header editing state
  const [editingHeaderTemplateId, setEditingHeaderTemplateId] = useState<string | null>(null);
  const [editingHeaderTypo, setEditingHeaderTypo] = useState<MemoTypography>({});
  const [editingHeader, setEditingHeader] = useState({
    headerStyle: 'letterhead' as 'letterhead' | 'simple',
    documentTitle: '',
    documentSubtitle: '',
    logoUrl: '',
    companyName: '',
    companyNameTh: '',
    memorandumTitle: '',
    addressText: '',
    memoNoLabel: '',
    refNoLabel: '',
    quotationLabel: '',
    jobNoLabel: '',
    dateLabel: '',
  });
  const [headerSaving, setHeaderSaving] = useState(false);

  const handleEditHeader = (template: MemoTemplate) => {
    const headerField = (template.fields || []).find((f) => f.type === 'company_header');
    setEditingHeaderTypo({ ...(headerField?.typography || {}) });
    const config = (headerField?.fieldConfig || {}) as Record<string, unknown>;
    const addressLines = (config.addressLines as string[]) || [];
    setEditingHeader({
      headerStyle: config.headerStyle === 'simple' ? 'simple' : 'letterhead',
      documentTitle: (config.documentTitle as string) || '',
      documentSubtitle: (config.documentSubtitle as string) || '',
      logoUrl: (config.logoUrl as string) || '',
      companyName: (config.companyName as string) || '',
      companyNameTh: (config.companyNameTh as string) || '',
      memorandumTitle: (config.memorandumTitle as string) ?? 'MEMORANDUM',
      addressText: addressLines.join('\n'),
      memoNoLabel: (config.memoNoLabel as string) || '',
      refNoLabel: (config.refNoLabel as string) || '',
      quotationLabel: (config.quotationLabel as string) || '',
      jobNoLabel: (config.jobNoLabel as string) || '',
      dateLabel: (config.dateLabel as string) || '',
    });
    setEditingHeaderTemplateId(template.id);
  };

  const handleSaveHeader = async () => {
    if (!editingHeaderTemplateId) return;
    setHeaderSaving(true);
    try {
      const template = templates.find((t) => t.id === editingHeaderTemplateId);
      if (!template) return;
      const fields = template.fields ? JSON.parse(JSON.stringify(template.fields)) : [];
      const headerIndex = fields.findIndex((f: MemoField) => f.type === 'company_header');
      const fieldConfig = {
        headerStyle: editingHeader.headerStyle,
        documentTitle: editingHeader.documentTitle,
        documentSubtitle: editingHeader.documentSubtitle,
        logoUrl: editingHeader.logoUrl,
        companyName: editingHeader.companyName,
        companyNameTh: editingHeader.companyNameTh,
        memorandumTitle: editingHeader.memorandumTitle,
        addressLines: editingHeader.addressText.split('\n').map((s) => s.trim()).filter(Boolean),
        memoNoLabel: editingHeader.memoNoLabel,
        refNoLabel: editingHeader.refNoLabel,
        quotationLabel: editingHeader.quotationLabel,
        jobNoLabel: editingHeader.jobNoLabel,
        dateLabel: editingHeader.dateLabel,
      };
      if (headerIndex >= 0) {
        fields[headerIndex].fieldConfig = fieldConfig;
        fields[headerIndex].typography = editingHeaderTypo;
      } else {
        fields.unshift({
          id: 'company_header_1',
          name: 'company_header',
          label: 'ข้อมูลบริษัท',
          type: 'company_header',
          required: false,
          fieldConfig,
          typography: editingHeaderTypo,
        });
      }
      await updateTemplate(editingHeaderTemplateId, { fields });
      setEditingHeaderTemplateId(null);
    } finally {
      setHeaderSaving(false);
    }
  };

  // Template CRUD (name + description only)
  const handleCreateTemplate = () => {
    setEditingTemplate(null);
    setTemplateForm({ name: '', description: '', allowCheckerApproverOverlap: false });
    setTemplateError('');
    setIsTemplateDialogOpen(true);
  };

  const handleEditTemplate = (template: MemoTemplate) => {
    setEditingTemplate(template);
    setTemplateForm({
      name: template.name,
      description: template.description || '',
      allowCheckerApproverOverlap: Boolean(template.allowCheckerApproverOverlap),
    });
    setTemplateError('');
    setIsTemplateDialogOpen(true);
  };

  const handleSaveTemplate = async () => {
    const name = templateForm.name.trim();
    if (!name) {
      setTemplateError('กรุณากรอกชื่อเทมเพลต');
      return;
    }
    setTemplateSaving(true);
    setTemplateError('');
    try {
      if (editingTemplate) {
        await updateTemplate(editingTemplate.id, {
          name,
          description: templateForm.description.trim(),
          allowCheckerApproverOverlap: templateForm.allowCheckerApproverOverlap,
        });
      } else {
        const sourceHeader = templates
          .find((t) => t.id === 'tpl_purchasing')
          ?.fields.find((f) => f.type === 'company_header');
        const fields: MemoField[] = [];
        if (sourceHeader) {
          fields.push(JSON.parse(JSON.stringify(sourceHeader)));
        } else {
          fields.push({
            id: 'company_header_1',
            name: 'company_header',
            label: 'ข้อมูลบริษัท',
            type: 'company_header',
            required: false,
            fieldConfig: {
              logoUrl: '/logo-df.png',
              companyName: 'MEMO',
              companyNameTh: '',
              memorandumTitle: '',
              addressLines: [],
              memoNoLabel: 'Memo No.',
              refNoLabel: 'REF. No.',
              quotationLabel: 'Quotation No.',
              jobNoLabel: 'Job No.',
              dateLabel: 'Date',
            },
          });
        }
        fields.push(
          {
            id: 'form_row_1',
            name: 'form_data',
            label: 'ฟอร์ม',
            type: 'form_row',
            required: false,
            fieldConfig: { fields: [] },
          },
          {
            id: 'body_text_1',
            name: 'body_text_1',
            label: 'เนื้อหา',
            type: 'body_text',
            required: false,
            fieldConfig: { lines: 12, placeholder: 'กรอกเนื้อหา...' },
          },
          {
            id: 'approval_grid_1',
            name: 'approval_grid_1',
            label: 'ลงชื่ออนุมัติ',
            type: 'approval_grid',
            required: false,
            fieldConfig: { columns: [{ title: 'ผู้ขออนุมัติ', subtitle: '' }], showTime: true },
          }
        );
        await createTemplate({
          name,
          description: templateForm.description.trim(),
          allowCheckerApproverOverlap: templateForm.allowCheckerApproverOverlap,
          fields,
          isActive: true,
        });
      }
      setIsTemplateDialogOpen(false);
    } catch (error) {
      setTemplateError(error instanceof Error ? error.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setTemplateSaving(false);
    }
  };

  const updateFixedCheckers = async (template: MemoTemplate, ids: string[]) => {
    try {
      await updateTemplate(template.id, { fixedCheckerIds: ids });
    } catch (error) {
      alert(error instanceof Error ? error.message : 'บันทึกผู้ตรวจสอบไม่สำเร็จ');
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (confirm('คุณต้องการลบเทมเพลตนี้ใช่หรือไม่?')) {
      await deleteTemplate(id);
    }
  };

  const handleDuplicateTemplate = async (template: MemoTemplate) => {
    const newName = prompt('ชื่อเทมเพลตใหม่:', `${template.name || 'เทมเพลต'} (คัดลอก)`);
    if (newName) {
      await duplicateTemplate(template.id, newName);
    }
  };

  // Section management
  const handleOpenSections = (template: MemoTemplate) => {
    setEditingSectionsFor(template);
    setSectionFields(template.fields ? JSON.parse(JSON.stringify(template.fields)) : []);
  };

  const handleSaveSections = async () => {
    if (!editingSectionsFor) return;
    setSectionSaving(true);
    try {
      await updateTemplate(editingSectionsFor.id, { fields: sectionFields });
      setEditingSectionsFor(null);
    } finally {
      setSectionSaving(false);
    }
  };

  const addSection = (type: MemoFieldType) => {
    const newField: MemoField = {
      id: Date.now().toString(),
      name: `section_${Date.now()}`,
      label: '',
      type,
      required: false,
      fieldConfig: {},
    };

    if (type === 'checkbox_group') {
      newField.fieldConfig = { options: ['เพื่อทราบ', 'เพื่อขอให้ดำเนินการ', 'ลูกค้ารายใหม่', 'เพื่อพิจารณา', 'เพื่อขออนุมัติ', 'ลูกค้ารายเก่า'] };
      newField.label = 'จุดประสงค์';
    } else if (type === 'dropdown_select') {
      newField.fieldConfig = { options: ['เพื่อทราบ', 'เพื่อขอให้ดำเนินการ', 'ลูกค้ารายใหม่', 'เพื่อพิจารณา', 'เพื่อขออนุมัติ', 'ลูกค้ารายเก่า'], placeholder: 'เลือกจุดประสงค์' };
      newField.label = 'จุดประสงค์';
    } else if (type === 'memo_type') {
      newField.fieldConfig = { options: [{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }] };
      newField.label = 'ประเภท Memo';
    } else if (type === 'body_text') {
      newField.fieldConfig = { lines: 12 };
      newField.label = 'เนื้อหา';
    } else if (type === 'approval_grid') {
      newField.fieldConfig = {
        columns: [
          { title: 'ผู้ขออนุมัติ', subtitle: '' },
          { title: 'ผู้ตรวจสอบ', subtitle: '' },
          { title: 'ผู้อนุมัติ', subtitle: '' },
        ],
        showTime: true,
      };
      newField.label = 'ลงชื่ออนุมัติ';
    } else if (type === 'section_title') {
      newField.label = 'MEMO';
    } else if (type === 'company_header') {
      newField.label = 'ข้อมูลบริษัท';
      newField.fieldConfig = {
        logoUrl: 'https://workflow.digitalfactory.co.th/logo/df_full_logo-01.png',
        companyName: 'Digital Factory Company Limited',
        companyNameTh: 'บริษัท ดิจิทัล แฟคตอรี่ จำกัด (สำนักงานใหญ่)',
        memorandumTitle: 'MEMORANDUM',
        addressLines: [
          'อาคารโอลิมเปียไทยทาวเวอร์ ชั้น 4 เลขที่ 444',
          'ถนนรัชดาภิเษก แขวงสามเสนนอก',
          'เขตห้วยขวาง กรุงเทพมหานคร 10310',
        ],
        memoNoLabel: 'MEMO NO.',
        refNoLabel: 'REF. NO. (if any)',
        quotationLabel: 'Quotation no.',
        jobNoLabel: 'Job no.',
        dateLabel: 'DATE',
      };
    }

    setSectionFields([...sectionFields, newField]);
  };

  const updateSection = (index: number, updates: Partial<MemoField>) => {
    const updated = [...sectionFields];
    updated[index] = { ...updated[index], ...updates };
    setSectionFields(updated);
  };

  const removeSection = (index: number) => {
    setSectionFields(sectionFields.filter((_, i) => i !== index));
  };

  const moveSectionUp = (index: number) => {
    if (index === 0) return;
    const updated = [...sectionFields];
    [updated[index - 1], updated[index]] = [updated[index], updated[index - 1]];
    setSectionFields(updated);
  };

  const moveSectionDown = (index: number) => {
    if (index === sectionFields.length - 1) return;
    const updated = [...sectionFields];
    [updated[index], updated[index + 1]] = [updated[index + 1], updated[index]];
    setSectionFields(updated);
  };

  // User CRUD
  const handleCreateUser = () => {
    setEditingUser(null);
    setUserForm({ username: '', password: '', email: '', displayName: '', role: 'user', department: '', position: '', isApprover: false });
    setIsUserDialogOpen(true);
  };

  const handleEditUser = (u: User) => {
    setEditingUser(u);
    setUserForm({
      username: u.username || '',
      password: '',
      email: u.email,
      displayName: u.displayName,
      role: u.role,
      department: u.department || '',
      position: u.position || '',
      isApprover: u.isApprover || false,
    });
    setIsUserDialogOpen(true);
  };

  const [userFormError, setUserFormError] = useState('');

  const handleSaveUser = async () => {
    setUserFormError('');

    if (!editingUser) {
      const duplicateUsername = users.find((u) => u.username === userForm.username);
      if (duplicateUsername) {
        setUserFormError('ชื่อผู้ใช้นี้ถูกใช้ไปแล้ว');
        return;
      }
    } else if (editingUser.username !== userForm.username) {
      const duplicateUsername = users.find((u) => u.username === userForm.username && u.id !== editingUser.id);
      if (duplicateUsername) {
        setUserFormError('ชื่อผู้ใช้นี้ถูกใช้ไปแล้ว');
        return;
      }
    }

    const adminCount = users.filter((u) => u.role === 'admin').length;
    const isCreatingAdmin = !editingUser && userForm.role === 'admin';
    const isChangingToAdmin = editingUser && editingUser.role !== 'admin' && userForm.role === 'admin';
    if ((isCreatingAdmin || isChangingToAdmin) && adminCount >= 1) {
      setUserFormError('มี Admin ได้เพียง 1 คนเท่านั้น');
      return;
    }

    const userData = { ...userForm };
    if (editingUser) {
      await updateUser(editingUser.id, userData);
    } else {
      await createUser({ ...userData });
    }
    setIsUserDialogOpen(false);
  };

  const handleDeleteUser = async (id: string) => {
    if (confirm('คุณต้องการลบผู้ใช้นี้ใช่หรือไม่?')) {
      await deleteUser(id);
    }
  };

  const handleToggleApprover = async (u: User) => {
    await updateUser(u.id, { isApprover: !u.isApprover });
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'admin': return <Badge>Admin</Badge>;
      default: return <Badge variant="outline">User</Badge>;
    }
  };

  // Master data handlers
  const handleSaveListItem = async () => {
    if (!newItemValue.trim() || !settings) return;
    const fieldMap = { position: 'positionOptions', department: 'departmentOptions', clientSpecific: 'clientSpecificOptions', vendorSpecific: 'vendorSpecificOptions', dfInternalAffairs: 'dfInternalAffairsOptions' } as const;
    const field = fieldMap[newItemField];
    const currentList = settings[field] || [];
    const value = newItemValue.trim();
    const norm = (s: string) => s.trim().toLowerCase();

    const nameUnchanged = editingItemIndex !== null && norm(currentList[editingItemIndex] || '') === norm(value);
    const isDup = !nameUnchanged && currentList.some((item, i) =>
      norm(item) === norm(value) &&
      (editingItemIndex === null || i !== editingItemIndex)
    );
    if (isDup) {
      setNewItemError(`"${value}" มีอยู่ในระบบแล้ว — ไม่บันทึกซ้ำ`);
      return;
    }

    let newList: string[];
    if (editingItemIndex !== null) {
      newList = [...currentList];
      newList[editingItemIndex] = value;
    } else {
      newList = [...currentList, value];
    }

    const updated = { ...settings, [field]: newList };
    await saveSettings(updated, user?.id || 'system');
    setSettings(updated);
    setIsNewItemDialogOpen(false);
    setEditingItemIndex(null);
    setNewItemValue('');
    setNewItemError('');
    if (newItemField !== 'position' && newItemField !== 'department') {
      syncOptionsToTemplate(newItemField, newList);
    }
  };

  const handleEditListItem = (field: 'position' | 'department' | 'clientSpecific' | 'vendorSpecific' | 'dfInternalAffairs', index: number) => {
    const fieldMap = { position: 'positionOptions', department: 'departmentOptions', clientSpecific: 'clientSpecificOptions', vendorSpecific: 'vendorSpecificOptions', dfInternalAffairs: 'dfInternalAffairsOptions' } as const;
    const list = settings?.[fieldMap[field]];
    setNewItemField(field);
    setNewItemValue(list?.[index] || '');
    setNewItemError('');
    setEditingItemIndex(index);
    setIsNewItemDialogOpen(true);
  };

  const handleDeleteListItem = async (field: 'position' | 'department' | 'clientSpecific' | 'vendorSpecific' | 'dfInternalAffairs', index: number) => {
    if (!settings) return;
    const fieldMap = { position: 'positionOptions', department: 'departmentOptions', clientSpecific: 'clientSpecificOptions', vendorSpecific: 'vendorSpecificOptions', dfInternalAffairs: 'dfInternalAffairsOptions' } as const;
    const settingField = fieldMap[field];
    const currentList = settings[settingField] || [];
    const newList = currentList.filter((_, i) => i !== index);
    const updated = { ...settings, [settingField]: newList };
    await saveSettings(updated, user?.id || 'system');
    setSettings(updated);
    if (field !== 'position' && field !== 'department') {
      syncOptionsToTemplate(field, newList);
    }
  };

  const syncOptionsToTemplate = async (fieldKey: 'clientSpecific' | 'vendorSpecific' | 'dfInternalAffairs', options: string[]) => {
    const tpl = templates.find((t) => t.id === 'tpl_purchasing') || templates[0];
    if (!tpl) return;
    const formRow = (tpl.fields || []).find((f) => f.type === 'form_row');
    if (!formRow) return;
    const config = (formRow.fieldConfig || {}) as { fields?: Array<{ name: string; options?: string[] }> };
    const fields = (config.fields || []).map((f) => f.name === fieldKey ? { ...f, options } : f);
    const newFormRow = { ...formRow, fieldConfig: { ...(formRow.fieldConfig as object || {}), fields } };
    const newFields = (tpl.fields || []).map((f) => f.type === 'form_row' ? newFormRow : f);
    try {
      await fetch(`/api/templates/${tpl.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...tpl, fields: newFields }),
      });
      setTemplates((prev) => prev.map((t) => t.id === tpl.id ? { ...t, fields: newFields } : t));
    } catch { /* ignore */ }
  };

  const handleSaveUserSheetConfig = async (cfg: SheetImportConfig) => {
    if (!settings) return;
    const updated = {
      ...settings,
      sheetImportConfigs: {
        ...(settings.sheetImportConfigs || {}),
        users: cfg,
      },
    };
    await saveSettings(updated, user?.id || 'system');
    setSettings(updated);
  };

  const handleImportUsers = async (rows: ImportUserRow[]) => {
    if (!settings || rows.length === 0) return;
    for (const r of rows) {
      await createUser({
        username: r.username,
        password: r.password,
        email: r.email,
        displayName: r.displayName,
        role: 'user',
        position: r.position,
        department: r.department,
        isApprover: false,
      });
    }
    const positions = [...(settings.positionOptions || [])];
    const posSet = new Set(positions);
    const departments = [...(settings.departmentOptions || [])];
    const deptSet = new Set(departments);
    for (const r of rows) {
      if (r.position && !posSet.has(r.position)) {
        posSet.add(r.position);
        positions.push(r.position);
      }
      if (r.department && !deptSet.has(r.department)) {
        deptSet.add(r.department);
        departments.push(r.department);
      }
    }
    const updated = { ...settings, positionOptions: positions, departmentOptions: departments };
    await saveSettings({ positionOptions: positions, departmentOptions: departments }, user?.id || 'system');
    setSettings(updated);
  };

  const toggleInSet = (set: Set<string>, id: string): Set<string> => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  };

  const handleBulkDeleteUsers = async () => {
    if (selectedUserIds.size === 0) return;
    if (!confirm(`ต้องการลบผู้ใช้ ${selectedUserIds.size} คนใช่หรือไม่?`)) return;
    for (const id of selectedUserIds) {
      await deleteUser(id);
    }
    setSelectedUserIds(new Set());
  };

  const handleBulkDeleteList = async (field: 'position' | 'department' | 'clientSpecific' | 'vendorSpecific' | 'dfInternalAffairs', selected: Set<string>) => {
    if (selected.size === 0 || !settings) return;
    if (!confirm(`ต้องการลบ ${selected.size} รายการใช่หรือไม่?`)) return;
    const fieldMap = { position: 'positionOptions', department: 'departmentOptions', clientSpecific: 'clientSpecificOptions', vendorSpecific: 'vendorSpecificOptions', dfInternalAffairs: 'dfInternalAffairsOptions' } as const;
    const settingField = fieldMap[field];
    const currentList = settings[settingField] || [];
    const newList = currentList.filter((opt) => !selected.has(opt));
    const updated = { ...settings, [settingField]: newList };
    await saveSettings(updated, user?.id || 'system');
    setSettings(updated);
    if (field === 'position') setSelectedPositions(new Set());
    else if (field === 'department') setSelectedDepartments(new Set());
    else if (field === 'clientSpecific') setSelectedClientSpecific(new Set());
    else if (field === 'vendorSpecific') setSelectedVendorSpecific(new Set());
    else setSelectedDfInternal(new Set());
    if (field !== 'position' && field !== 'department') {
      syncOptionsToTemplate(field, newList);
    }
  };

  return (
    <>
      <Tabs value={settingsTab} onValueChange={setSettingsTab} className="space-y-4">
        <div className="sm:hidden">
          <Select value={settingsTab} onValueChange={setSettingsTab}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="เลือกหมวดการตั้งค่า" />
            </SelectTrigger>
            <SelectContent>
              {SETTINGS_SECTIONS.map((section) => (
                <SelectItem key={section.value} value={section.value}>{section.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <TabsList className="w-full max-sm:hidden flex-nowrap justify-start gap-0.5 overflow-x-auto [&>button]:shrink-0 [&>button]:px-2 [&>button]:text-xs">
          <TabsTrigger value="syslog" className="flex items-center space-x-2"><Activity className="hidden h-4 w-4" /><span>Syslog</span></TabsTrigger>
          <TabsTrigger value="users" className="flex items-center space-x-2"><Users className="hidden h-4 w-4" /><span>ผู้ใช้</span></TabsTrigger>
          <TabsTrigger value="department-heads" className="flex items-center space-x-2"><Users className="hidden h-4 w-4" /><span>หัวหน้าแผนก</span></TabsTrigger>
          <TabsTrigger value="announcement" className="flex items-center space-x-2"><Megaphone className="hidden h-4 w-4" /><span>ประกาศ</span></TabsTrigger>
          <TabsTrigger value="master-data" className="flex items-center space-x-2"><Settings2 className="hidden h-4 w-4" /><span>ข้อมูลหลัก</span></TabsTrigger>
          <TabsTrigger value="smtp" className="flex items-center space-x-2"><Mail className="hidden h-4 w-4" /><span>ตั้งค่าอีเมล</span></TabsTrigger>
          <TabsTrigger value="email-format" className="flex items-center space-x-2"><FileText className="hidden h-4 w-4" /><span>เนื้อหาอีเมล</span></TabsTrigger>
          <TabsTrigger value="templates" className="flex items-center space-x-2"><FileText className="hidden h-4 w-4" /><span>เทมเพลต</span></TabsTrigger>
          <TabsTrigger value="deadline" className="flex items-center space-x-2"><Clock className="hidden h-4 w-4" /><span>Deadline</span></TabsTrigger>
          <TabsTrigger value="manual" className="flex items-center space-x-2"><HelpCircle className="hidden h-4 w-4" /><span>คู่มือการใช้งาน</span></TabsTrigger>
          <TabsTrigger value="drive" className="flex items-center space-x-2"><Paperclip className="hidden h-4 w-4" /><span>ไฟล์แนบ / Drive</span></TabsTrigger>
          <TabsTrigger value="memo-list" className="flex items-center space-x-2"><ListChecks className="hidden h-4 w-4" /><span>หน้า My Memo</span></TabsTrigger>
        </TabsList>

        {/* Syslog */}
        <TabsContent value="syslog">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <CardTitle>System Log</CardTitle>
                  <CardDescription>บันทึกการทำงานของระบบ (อัปเดตอัตโนมัติ)</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{syslogs.length} รายการ</Badge>
                  <Button variant="outline" size="sm" onClick={handleClearOldSyslogs} disabled={syslogClearing}>
                    {syslogClearing ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1 h-4 w-4" />}
                    ล้าง log เก่า 30 วัน
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative max-sm:w-full">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder="ค้นหา log..."
                    className="w-64 pl-8 h-9 max-sm:w-full"
                    value={syslogSearch}
                    onChange={(e) => setSyslogSearch(e.target.value)}
                  />
                </div>
                <Select value={syslogLevel} onValueChange={setSyslogLevel}>
                  <SelectTrigger className="w-36 h-9 max-sm:w-full"><SelectValue placeholder="Level" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ทุกระดับ</SelectItem>
                    <SelectItem value="info">info</SelectItem>
                    <SelectItem value="warning">warning</SelectItem>
                    <SelectItem value="error">error</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={syslogCategory} onValueChange={setSyslogCategory}>
                  <SelectTrigger className="w-40 h-9 max-sm:w-full"><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ทุกหมวด</SelectItem>
                    <SelectItem value="auth">auth</SelectItem>
                    <SelectItem value="api">api</SelectItem>
                    <SelectItem value="firebase">firebase</SelectItem>
                    <SelectItem value="system">system</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[160px] sm:w-[200px]">วันที่/เวลา</TableHead>
                      <TableHead className="w-[80px] hidden md:table-cell">Level</TableHead>
                      <TableHead className="w-[100px] hidden md:table-cell">Category</TableHead>
                      <TableHead>ข้อความ</TableHead>
                      <TableHead className="w-[120px] hidden md:table-cell">ผู้ใช้</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {syslogs.length === 0 ? (
                      <TableRow><TableCell colSpan={5} className="text-center text-slate-600 py-8">ยังไม่มี Syslog</TableCell></TableRow>
                    ) : (
                      syslogs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-sm">
                            {log.timestamp instanceof Date ? (
                              <span className="inline-block leading-tight">
                                <span className="whitespace-nowrap">{formatThaiDate(log.timestamp)}</span>{' '}
                                <span className="whitespace-nowrap">{formatActionTime(log.timestamp)} น.</span>
                              </span>
                            ) : (
                              '-'
                            )}
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            <Badge variant={log.level === 'error' ? 'destructive' : log.level === 'warning' ? 'secondary' : 'default'}>
                              {log.level}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            <Badge variant="outline">{log.category}</Badge>
                          </TableCell>
                          <TableCell className="text-sm">{log.message}</TableCell>
                          <TableCell className="text-sm hidden md:table-cell">{log.userName || '-'}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SMTP */}
        <TabsContent value="smtp">
          <Card>
            <CardContent className="p-6">
              {/* Server Status */}
              {serverStatus && !serverStatus.startsWith('เชื่อมต่อ') && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3">
                  <WifiOff className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-red-600">Server ส่งเมลยังไม่พร้อมใช้งาน</div>
                    <div className="text-xs text-red-500 mt-1">{serverStatus}</div>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleCheckServer}><RefreshCw className="h-3 w-3 mr-1" />ตรวจสอบอีกครั้ง</Button>
                </div>
              )}

              {/* SMTP Card */}
              <div className="border rounded-xl overflow-hidden mb-4">
                <div className="flex items-center gap-3 p-4 bg-slate-50 border-b">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center"><Settings className="h-5 w-5" /></div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Mail Server (SMTP)</div>
                    <div className="text-xs text-slate-500">ตั้งค่า server สำหรับส่งอีเมล</div>
                  </div>
                </div>
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
                    <div className="space-y-1.5"><Label className="text-xs">SMTP Host</Label><Input value={settings?.smtp.host || ''} onChange={(e) => setSettings({ ...settings!, smtp: { ...settings!.smtp, host: e.target.value } })} placeholder="smtp.gmail.com" /></div>
                    <div className="space-y-1.5"><Label className="text-xs">SMTP Port</Label><Input value={settings?.smtp.port || 587} onChange={(e) => setSettings({ ...settings!, smtp: { ...settings!.smtp, port: parseInt(e.target.value) || 587 } })} placeholder="587" /></div>
                    <div className="space-y-1.5"><Label className="text-xs">Username</Label><Input type="email" value={settings?.smtp.user || ''} onChange={(e) => setSettings({ ...settings!, smtp: { ...settings!.smtp, user: e.target.value } })} placeholder="user@gmail.com" /></div>
                    <div className="space-y-1.5"><Label className="text-xs">Password</Label><Input type="password" value={settings?.smtp.password || ''} onChange={(e) => setSettings({ ...settings!, smtp: { ...settings!.smtp, password: e.target.value } })} placeholder="รหัสผ่านหรือ App Password" /></div>
                    <div className="space-y-1.5"><Label className="text-xs">From Name</Label><Input value={settings?.smtp.fromName || ''} onChange={(e) => setSettings({ ...settings!, smtp: { ...settings!.smtp, fromName: e.target.value } })} placeholder="MemoHub" /></div>
                    <div className="space-y-1.5"><Label className="text-xs">From Email Address</Label><Input type="email" value={settings?.smtp.fromEmail || ''} onChange={(e) => setSettings({ ...settings!, smtp: { ...settings!.smtp, fromEmail: e.target.value } })} placeholder="noreply@company.com" /></div>
                  </div>

                  {/* Gmail hint */}
                  {/(gmail|googlemail)\./.test((settings?.smtp.host || '').toLowerCase()) && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
                      Gmail ต้องใช้ <strong>App Password</strong> (16 หลัก เช่น <code className="bg-slate-100 px-1 py-0.5 rounded text-[11px]">abcd efgh ijkl mnop</code>) แทนรหัสผ่านปกติ —
                      เปิด <strong>2-Step Verification</strong> แล้วไปที่ <strong>Google Account → Security → App passwords</strong> เพื่อสร้าง
                    </div>
                  )}

                  {/* Encryption */}
                  <div className="flex items-center gap-3">
                    <Label className="text-xs whitespace-nowrap">Encryption:</Label>
                    <Select
                      value={settings?.smtp.encryption || 'TLS'}
                      onValueChange={(v) => {
                        const port = v === 'SSL' ? 465 : 587;
                        setSettings({ ...settings!, smtp: { ...settings!.smtp, encryption: v, secure: v === 'SSL', port } });
                      }}
                    >
                      <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="TLS">TLS</SelectItem>
                        <SelectItem value="SSL">SSL</SelectItem>
                        <SelectItem value="None">None</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-xs text-slate-400">Port <code className="bg-slate-100 px-1 py-0.5 rounded text-[11px]">465</code> = SSL (implicit TLS) | Port <code className="bg-slate-100 px-1 py-0.5 rounded text-[11px]">587</code> = TLS (STARTTLS) — ระบบปรับ Encryption ให้อัตโนมัติตาม Port</p>

                  <div className="flex justify-end">
                    <Button onClick={handleSaveSMTP} disabled={saving}><Save className="mr-2 h-4 w-4" />{saving ? 'กำลังบันทึก...' : 'Save Configuration'}</Button>
                  </div>
                </div>
              </div>

              {/* Test Configuration Card */}
              <div className="border rounded-xl overflow-hidden">
                <div className="flex items-center gap-3 p-4 bg-slate-50 border-b">
                  <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center"><Mail className="h-5 w-5" /></div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Test Configuration</div>
                    <div className="text-xs text-slate-500">ส่งอีเมลทดสอบเพื่อตรวจสอบการตั้งค่า</div>
                  </div>
                </div>
                <div className="p-5 space-y-4">
                  <div className="space-y-1.5"><Label className="text-xs">Recipient Email</Label><Input type="email" value={testEmailTo} onChange={(e) => { setTestEmailTo(e.target.value); setTestEmailResult(null); }} placeholder="user@company.com" /></div>
                  {testEmailResult && (
                    <div className={`p-3 rounded-lg text-sm ${testEmailResult.success ? 'bg-green-50 border border-green-200 text-green-700' : 'bg-red-50 border border-red-200 text-red-700'}`}>
                      {testEmailResult.code && <span className="font-mono text-xs mr-1">[{testEmailResult.code}]</span>}
                      {testEmailResult.error || (testEmailResult.success && 'ส่งอีเมลสำเร็จ!')}
                    </div>
                  )}
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
                    สำหรับ <strong>Gmail</strong>: ถ้าเปิด 2-Step Verification ต้องใช้ <strong>App Password</strong> (Google Account → Security → App passwords) ไม่ใช้รหัสผ่านปกติ; ถ้ายังส่งไม่ได้ให้ไปเปิด
                    <code className="bg-slate-100 px-1 py-0.5 rounded text-[11px]">Allow less secure apps</code> หรือใช้ SMTP Port <code className="bg-slate-100 px-1 py-0.5 rounded text-[11px]">587</code> (TLS)
                  </div>
                  <div className="flex justify-end">
                    <Button variant="outline" onClick={handleTestEmail} disabled={testEmailSending || !testEmailTo}>
                      <Send className="mr-2 h-4 w-4" />{testEmailSending ? 'กำลังส่ง...' : 'Send Test Email'}
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Email Format */}
        <TabsContent value="email-format">
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>ตั้งค่าฟอร์แมทอีเมล</CardTitle>
              <CardDescription>กำหนดรูปแบบอีเมลแจ้งเตือนแต่ละประเภท (ใช้ตัวแปร {'{variable}'} ได้)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Section 1: Email to approvers (when memo is created) */}
              <div className="space-y-4 p-4 rounded-lg border border-blue-200 bg-blue-50/50">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                  <h3 className="text-sm font-semibold text-blue-900">อีเมลแจ้งผู้อนุมัติ (เมื่อสร้าง Memo ใหม่)</h3>
                </div>
                <div className="space-y-2">
                  <Label>หัวข้ออีเมล (Subject)</Label>
                  <Input
                    value={settings?.emailFormat?.subject || '[MemoHub] {memo_number} - {subject}'}
                    onChange={(e) => setSettings({ ...settings!, emailFormat: { ...settings?.emailFormat, subject: e.target.value, body: settings?.emailFormat?.body || '' } })}
                    placeholder="[MemoHub] {memo_number} - {subject}"
                  />
                  <EmailVariableHint />
                </div>
                <div className="space-y-2">
                  <Label>เนื้อหาอีเมล (Body)</Label>
                  <Textarea
                    rows={5}
                    value={settings?.emailFormat?.body || ''}
                    onChange={(e) => setSettings({ ...settings!, emailFormat: { ...settings?.emailFormat, subject: settings?.emailFormat?.subject || '[MemoHub] {memo_number} - {subject}', body: e.target.value } })}
                    placeholder={`สวัสดีค่ะ/ครับ

มี Memo ใหม่รอการอนุมัติของท่าน

เลขที่: {memo_number}
เรื่อง: {title}
ผู้สร้าง: {owner_name}
Deadline: {deadline}`}
                  />
                  <EmailVariableHint />
                </div>
              </div>

              {/* Section 2: Email to requester (when someone acts) */}
              <div className="space-y-4 p-4 rounded-lg border border-green-200 bg-green-50/50">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <h3 className="text-sm font-semibold text-green-900">อีเมลแจ้งผู้สร้าง (เมื่อมีคนอนุมัติ/ปฏิเสธ)</h3>
                </div>
                <div className="space-y-2">
                  <Label>หัวข้ออีเมล (Subject)</Label>
                  <Input
                    value={settings?.emailFormat?.ownerSubject || '[MemoHub] {memo_number} {action_label}โดย {actor_name}'}
                    onChange={(e) => setSettings({ ...settings!, emailFormat: { subject: settings?.emailFormat?.subject || '', body: settings?.emailFormat?.body || '', preview: settings?.emailFormat?.preview || '', ...settings?.emailFormat, ownerSubject: e.target.value } })}
                    placeholder="[MemoHub] {memo_number} {action_label}โดย {actor_name}"
                  />
                  <EmailVariableHint />
                </div>
                <div className="space-y-2">
                  <Label>เนื้อหาอีเมล (Body)</Label>
                  <Textarea
                    rows={5}
                    value={settings?.emailFormat?.ownerBody || ''}
                    onChange={(e) => setSettings({ ...settings!, emailFormat: { subject: settings?.emailFormat?.subject || '', body: settings?.emailFormat?.body || '', preview: settings?.emailFormat?.preview || '', ...settings?.emailFormat, ownerBody: e.target.value } })}
                    placeholder={`สวัสดีค่ะ/ครับ

Memo ของท่านมีการดำเนินการ: {action_label}โดย {actor_name}
เลขที่: {memo_number}
เรื่อง: {title}`}
                  />
                  <EmailVariableHint />
                </div>
              </div>

              {/* Section 3: Email to other approvers (when someone acts) */}
              <div className="space-y-4 p-4 rounded-lg border border-orange-200 bg-orange-50/50">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-orange-500" />
                  <h3 className="text-sm font-semibold text-orange-900">อีเมลแจ้งผู้อนุมัติคนอื่น (เมื่อมีคนอนุมัติ/ปฏิเสธ)</h3>
                </div>
                <div className="space-y-2">
                  <Label>หัวข้ออีเมล (Subject)</Label>
                  <Input
                    value={settings?.emailFormat?.approverSubject || '[MemoHub] {memo_number} - {subject} — มีผู้ดำเนินการแล้ว'}
                    onChange={(e) => setSettings({ ...settings!, emailFormat: { subject: settings?.emailFormat?.subject || '', body: settings?.emailFormat?.body || '', preview: settings?.emailFormat?.preview || '', ...settings?.emailFormat, approverSubject: e.target.value } })}
                    placeholder="[MemoHub] {memo_number} - {subject} — มีผู้ดำเนินการแล้ว"
                  />
                  <EmailVariableHint />
                </div>
                <div className="space-y-2">
                  <Label>เนื้อหาอีเมล (Body)</Label>
                  <Textarea
                    rows={5}
                    value={settings?.emailFormat?.approverBody || ''}
                    onChange={(e) => setSettings({ ...settings!, emailFormat: { subject: settings?.emailFormat?.subject || '', body: settings?.emailFormat?.body || '', preview: settings?.emailFormat?.preview || '', ...settings?.emailFormat, approverBody: e.target.value } })}
                    placeholder={`สวัสดีค่ะ/ครับ คุณ{approver_name}

มีผู้ดำเนินการ Memo เรื่อง {title} แล้ว
เลขที่: {memo_number}
ดำเนินการโดย: {actor_name} → {action_label}`}
                  />
                  <EmailVariableHint />
                </div>
              </div>

              {/* Section 4: CC recipients (view-only) */}
              <div className="space-y-4 p-4 rounded-lg border border-purple-200 bg-purple-50/50">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-purple-500" />
                  <h3 className="text-sm font-semibold text-purple-900">อีเมลแจ้งผู้รับ CC (view-only)</h3>
                </div>
                <div className="space-y-2">
                  <Label>หัวข้ออีเมล (Subject)</Label>
                  <Input
                    value={settings?.emailFormat?.ccSubject || ''}
                    onChange={(e) => setSettings({ ...settings!, emailFormat: { ...settings?.emailFormat, subject: settings?.emailFormat?.subject || '', body: settings?.emailFormat?.body || '', ccSubject: e.target.value } })}
                    placeholder={DEFAULT_CC_SUBJECT}
                  />
                  <EmailVariableHint />
                </div>
                <div className="space-y-2">
                  <Label>เนื้อหาอีเมล (Body)</Label>
                  <Textarea
                    rows={5}
                    value={settings?.emailFormat?.ccBody || ''}
                    onChange={(e) => setSettings({ ...settings!, emailFormat: { ...settings?.emailFormat, subject: settings?.emailFormat?.subject || '', body: settings?.emailFormat?.body || '', ccBody: e.target.value } })}
                    placeholder={DEFAULT_CC_BODY}
                  />
                  <EmailVariableHint />
                  <p className="text-xs text-slate-500">ถ้าเว้นว่าง ระบบจะใช้ Subject/Body หลักของอีเมลผู้อนุมัติ</p>
                </div>
              </div>

              {/* Section 5: Urgent emails */}
              <div className="space-y-4 p-4 rounded-lg border border-red-200 bg-red-50/50">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-red-500" />
                  <h3 className="text-sm font-semibold text-red-900">อีเมลอนุมัติเร่งด่วน (Urgent!)</h3>
                </div>
                <p className="text-xs text-slate-600">
                  ใช้หัวข้อและเนื้อหาปกติของแต่ละประเภท แล้วเติมเฉพาะคำขึ้นต้นและข้อความท้าย
                </p>
                {(settings?.emailFormat ? [
                  {
                    label: 'อีเมลแจ้งผู้อนุมัติ (สร้างใหม่)',
                    prefixKey: 'urgentInitialSubjectPrefix',
                    footerKey: 'urgentInitialFooter',
                    baseSubject: settings.emailFormat.subject || DEFAULT_APPROVER_SUBJECT,
                    baseBody: settings.emailFormat.body || DEFAULT_APPROVER_BODY,
                  },
                  {
                    label: 'อีเมลแจ้งผู้สร้าง',
                    prefixKey: 'urgentOwnerSubjectPrefix',
                    footerKey: 'urgentOwnerFooter',
                    baseSubject: settings.emailFormat.ownerSubject || DEFAULT_OWNER_SUBJECT,
                    baseBody: settings.emailFormat.ownerBody || DEFAULT_OWNER_BODY,
                  },
                  {
                    label: 'อีเมลแจ้งผู้อนุมัติคนอื่น',
                    prefixKey: 'urgentApproverSubjectPrefix',
                    footerKey: 'urgentApproverFooter',
                    baseSubject: settings.emailFormat.approverSubject || DEFAULT_APPROVER_SUBJECT,
                    baseBody: settings.emailFormat.approverBody || DEFAULT_APPROVER_BODY,
                  },
                  {
                    label: 'อีเมลแจ้ง CC',
                    prefixKey: 'urgentCcSubjectPrefix',
                    footerKey: 'urgentCcFooter',
                    baseSubject: settings.emailFormat.ccSubject || settings.emailFormat.subject || DEFAULT_CC_SUBJECT,
                    baseBody: settings.emailFormat.ccBody || settings.emailFormat.body || DEFAULT_CC_BODY,
                  },
                ] : []).map((group) => {
                  const format = (settings?.emailFormat || {}) as Record<string, string | undefined>;
                  const prefix = format[group.prefixKey] ?? '';
                  const footer = format[group.footerKey] ?? '';
                  return (
                    <div key={group.label} className="space-y-2 rounded-lg border bg-white p-3">
                      <p className="text-sm font-medium text-slate-800">{group.label}</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label className="text-xs">คำขึ้นต้นหัวข้อ</Label>
                          <Input
                            value={prefix}
                            onChange={(e) => updateEmailFormatField(group.prefixKey, e.target.value)}
                            placeholder={DEFAULT_URGENT_SUBJECT_PREFIX}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">ข้อความท้ายเนื้อหา</Label>
                          <Input
                            value={footer}
                            onChange={(e) => updateEmailFormatField(group.footerKey, e.target.value)}
                            placeholder={DEFAULT_URGENT_FOOTER}
                          />
                        </div>
                      </div>
                      <div className="space-y-1 rounded bg-slate-50 p-2 text-xs text-slate-600">
                        <p className="break-words">
                          <span className="font-medium">ตัวอย่างหัวข้อ:</span>{' '}
                          {`${prefix || DEFAULT_URGENT_SUBJECT_PREFIX} ${group.baseSubject}`}
                        </p>
                        <p className="break-words">
                          <span className="font-medium">ตัวอย่างท้ายเนื้อหา:</span>{' '}
                          {footer || DEFAULT_URGENT_FOOTER}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Section 6: Preview Template */}
              <div className="space-y-2 pt-2 border-t">
                <Label>ตัวอย่าง Memo ในอีเมล (Preview Template)</Label>
                <Textarea
                  rows={10}
                  value={settings?.emailFormat?.preview || ''}
                  onChange={(e) => setSettings({ ...settings!, emailFormat: { ...settings?.emailFormat, subject: settings?.emailFormat?.subject || '[MemoHub] {memo_number} - {subject}', body: settings?.emailFormat?.body || '', preview: e.target.value } })}
                  placeholder={`เลขที่: {memo_number}
หัวข้อ: {title}
ผู้สร้าง: {owner_name} ({department})
Deadline: {deadline}

{form_fields}

{body_text}

{approval_grid}`}
                />
                <EmailVariableHint />
              </div>

              <div className="flex items-center gap-2">
                <Button onClick={handleSaveEmailFormat} disabled={saving}>
                  <Save className="mr-2 h-4 w-4" />{saving ? 'กำลังบันทึก...' : 'บันทึกฟอร์แมท'}
                </Button>
              </div>
              <div className="rounded-lg border bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-700 mb-2">ตัวอย่างอีเมลที่จะส่ง:</p>
                <div className="text-sm text-slate-600 space-y-1 bg-white rounded-md p-3 border">
                  <p className="font-medium">Subject: [MemoHub] MH-20260903-0001 - จัดซื้อ/จัดจ้าง</p>
                  <hr className="my-2" />
                  <p>สวัสดีค่ะ/ครับ</p>
                  <p className="mt-2">มี Memo ใหม่รอการอนุมัติของท่าน</p>
                  <div className="mt-3 border border-slate-200 rounded-lg overflow-hidden">
                    <div className="bg-slate-50 px-3 py-2 border-b border-slate-200">
                      <span className="font-medium">MH-20260903-0001</span> — <span>จัดซื้อ/จัดจ้าง</span>
                      <span className="ml-2 text-xs text-blue-600">รออนุมัติ</span>
                    </div>
                    <div className="p-3 space-y-1 text-xs">
                      <p><strong>ผู้สร้าง:</strong> พราวไพลิน สุขุมเดชะ (ไอที)</p>
                      <p><strong>Deadline:</strong> 10 กันยายน 2569</p>
                      <div className="mt-2 border-t pt-2">
                        <p className="font-medium mb-1">สถานะการอนุมัติ:</p>
                        <p className="text-green-600">✓ ผู้ขออนุมัติ — พราวไพลิน สุขุมเดชะ</p>
                        <p className="text-orange-500">○ ตรวจสอบ — ผู้ดูแลระบบ</p>
                        <p className="text-orange-500">○ อนุมัติ — จิรพล ยาวะพันธุ์</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 text-center">
                    <span className="inline-block px-6 py-2 bg-green-600 text-white text-xs rounded-lg font-semibold">อนุมัติ</span>
                    <span className="inline-block px-6 py-2 bg-red-600 text-white text-xs rounded-lg font-semibold ml-2">ปฏิเสธ</span>
                  </div>
                  <div className="mt-2 text-center">
                    <span className="inline-block px-5 py-2 bg-slate-900 text-white text-xs rounded-lg font-semibold">ดูเอกสาร</span>
                  </div>
                  <div className="mt-2 text-center">
                    <span className="text-xs text-blue-600 underline">เข้าสู่ระบบเพื่อดูเอกสาร</span>
                  </div>
                  <p className="mt-2 text-slate-400 text-center text-xs">ลิงค์นี้จะหมดอายุใน 7 วัน</p>
                  <p className="text-slate-400 text-center text-xs">MemoHub Digital Memo & Approval System</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Deadline */}
        <TabsContent value="deadline">
          <Card>
            <CardHeader><CardTitle>ตั้งค่า Deadline</CardTitle><CardDescription>กำหนดระยะเวลาสูงสุดของ Memo ก่อนถูกยกเลิกอัตโนมัติ</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>จำนวนวัน (นับจากวันที่สร้าง)</Label>
                <Input type="number" min="1" max="365" value={settings?.deadlineDays || 7} onChange={(e) => setSettings({ ...settings!, deadlineDays: parseInt(e.target.value) })} />
                <p className="text-sm text-slate-600">Memo จะถูกยกเลิกอัตโนมัติหากไม่ได้รับการอนุมัติภายใน {settings?.deadlineDays || 7} วัน</p>
              </div>
              <Button onClick={handleSaveDeadline} disabled={saving}><Save className="mr-2 h-4 w-4" />{saving ? 'กำลังบันทึก...' : 'บันทึก'}</Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* User Manual Tab */}
        <TabsContent value="manual">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-4 flex-wrap gap-3">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-blue-600" />
                  จัดการเนื้อหาคู่มือการใช้งาน (User Manual)
                </CardTitle>
                <CardDescription>
                  แก้ไขเนื้อหาคู่มือที่จะแสดงให้กับผู้ใช้งานในระบบ ทั้งฝั่งผู้อนุมัติ (Approver) และผู้สร้างเอกสาร (Creator)
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowManualPreview(!showManualPreview)}
                  className="flex items-center gap-1.5"
                >
                  <Eye className="h-4 w-4 text-slate-600" />
                  {showManualPreview ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่างผลลัพธ์'}
                </Button>
                <Button
                  onClick={handleSaveManual}
                  disabled={manualSaving}
                  className="bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5"
                >
                  {manualSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : manualSaveSuccess ? (
                    <CheckCircle className="h-4 w-4 text-green-300" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {manualSaving ? 'กำลังบันทึก...' : manualSaveSuccess ? 'บันทึกสำเร็จ!' : 'บันทึกคู่มือ'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Manual Type Switcher */}
              <div className="flex items-center justify-between border-b pb-3 flex-wrap gap-2">
                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveManualEditTab('approver')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      activeManualEditTab === 'approver'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    คู่มือสำหรับ Approver (มีสิทธิ์อนุมัติ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveManualEditTab('creator')}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      activeManualEditTab === 'creator'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    คู่มือสำหรับ Creator (สร้างและจัดการ Memo)
                  </button>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleResetManualToDefault(activeManualEditTab)}
                  className="text-xs text-slate-500 hover:text-red-600"
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1" />
                  รีเซ็ตเป็นค่าเริ่มต้น
                </Button>
              </div>

              {/* Format Help / Tip */}
              <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-lg text-xs text-blue-900 flex items-start gap-2">
                <span className="font-bold text-blue-600 shrink-0">💡 รูปแบบการเขียน:</span>
                <span className="text-slate-600 leading-relaxed">
                  ใช้ <code className="bg-white px-1.5 py-0.5 rounded border border-blue-200 font-mono text-[11px]">### หัวข้อข้อความ</code> สำหรับสร้างการ์ดหัวข้อใหม่, 
                  ใช้ <code className="bg-white px-1.5 py-0.5 rounded border border-blue-200 font-mono text-[11px]">• ข้อความ</code> หรือ <code className="bg-white px-1.5 py-0.5 rounded border border-blue-200 font-mono text-[11px]">- ข้อความ</code> สำหรับรายการย่อย, 
                  และใช้ <code className="bg-white px-1.5 py-0.5 rounded border border-blue-200 font-mono text-[11px]">**ตัวหนา**</code> เพื่อเน้นข้อความ
                </span>
              </div>

              {/* Textarea */}
              <div className="grid grid-cols-1 gap-4">
                {activeManualEditTab === 'approver' ? (
                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-slate-700">
                      เนื้อหาคู่มือ: ฝั่งผู้อนุมัติ (Approver Manual)
                    </Label>
                    <Textarea
                      rows={16}
                      className="font-mono text-xs leading-relaxed"
                      value={approverManualText}
                      onChange={(e) => setApproverManualText(e.target.value)}
                      placeholder="ใส่เนื้อหาคู่มือการอนุมัติ..."
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-slate-700">
                      เนื้อหาคู่มือ: ฝั่งผู้สร้างเอกสาร (Creator Manual)
                    </Label>
                    <Textarea
                      rows={16}
                      className="font-mono text-xs leading-relaxed"
                      value={creatorManualText}
                      onChange={(e) => setCreatorManualText(e.target.value)}
                      placeholder="ใส่เนื้อหาคู่มือการสร้าง Memo..."
                    />
                  </div>
                )}
              </div>

              {/* Live Preview Panel */}
              {showManualPreview && (
                <div className="mt-4 pt-4 border-t space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-sm text-slate-800 flex items-center gap-2">
                      <Eye className="h-4 w-4 text-blue-600" />
                      ตัวอย่างการแสดงผลจริงในหน้าต่างคู่มือ (
                      {activeManualEditTab === 'approver' ? 'ฝั่ง Approver' : 'ฝั่ง Creator'}
                      )
                    </h4>
                    <span className="text-xs text-slate-400">Live Preview</span>
                  </div>
                  <div className="border rounded-xl p-5 bg-slate-50/70 max-h-[500px] overflow-y-auto">
                    <ManualContentRenderer
                      content={
                        activeManualEditTab === 'approver'
                          ? approverManualText
                          : creatorManualText
                      }
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Google Drive attachments */}
        <TabsContent value="drive">
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Settings2 className="h-4 w-4" />ข้อมูลเชื่อมต่อ (Service Account)</CardTitle>
                <CardDescription>ตั้งค่าผ่านระบบ — บันทึกแล้วมีผลทันที ไม่ต้องแก้ไฟล์ .env หรือ deploy ใหม่</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300"
                    checked={settings.driveConfig?.enabled !== false}
                    onChange={(e) => updateDriveConfig({ enabled: e.target.checked })}
                  />
                  ใช้การตั้งค่าจากระบบ (แทน Environment Variable)
                </label>

                <div>
                  <Label className="text-xs">Service Account JSON หรือ Private Key</Label>
                  <Textarea
                    rows={6}
                    spellCheck={false}
                    className="font-mono text-xs"
                    value={settings.driveConfig?.privateKey || ''}
                    onChange={(e) => updateDriveConfig({ privateKey: e.target.value })}
                    placeholder="วาง JSON ทั้งไฟล์จาก Google Cloud Console หรือเฉพาะค่า private_key"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    แนะนำให้วาง JSON ทั้งไฟล์ ระบบจะอ่านอีเมลและ private key ให้อัตโนมัติ
                  </p>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <Label className="text-xs">Service Account Email</Label>
                    <Input
                      value={settings.driveConfig?.serviceAccountEmail || ''}
                      onChange={(e) => updateDriveConfig({ serviceAccountEmail: e.target.value })}
                      placeholder="name@project.iam.gserviceaccount.com"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Project ID (ไม่บังคับ)</Label>
                    <Input
                      value={settings.driveConfig?.projectId || ''}
                      onChange={(e) => updateDriveConfig({ projectId: e.target.value })}
                      placeholder="intappprojects"
                    />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <Label className="text-xs">Root Folder ID / Shared Drive ID *</Label>
                    <Input
                      value={settings.driveConfig?.rootFolderId || ''}
                      onChange={(e) => updateDriveConfig({ rootFolderId: e.target.value })}
                      placeholder="0AA..."
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Shared Drive ID (ไม่บังคับ)</Label>
                    <Input
                      value={settings.driveConfig?.sharedDriveId || ''}
                      onChange={(e) => updateDriveConfig({ sharedDriveId: e.target.value })}
                      placeholder="0AA..."
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={handleSaveDriveConfig} disabled={driveSaving}>
                    {driveSaving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
                    บันทึกการเชื่อมต่อ
                  </Button>
                  {driveSaveMessage && (
                    <span className={`text-sm ${driveSaveMessage.includes('สำเร็จ') ? 'text-green-600' : 'text-red-600'}`}>
                      {driveSaveMessage}
                    </span>
                  )}
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                  ต้องแชร์โฟลเดอร์/Shared Drive ให้ Service Account (อีเมลด้านบน) เป็น Editor ก่อน ระบบจึงจะอัปโหลดไฟล์ได้
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Paperclip className="h-4 w-4" />การเชื่อมต่อ Google Drive</CardTitle>
                <CardDescription>ไฟล์แนบของ Memo จะถูกเก็บใน Shared Drive ขององค์กร แยกโฟลเดอร์ตามแผนกของผู้สร้าง</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={handleCheckDrive} disabled={driveChecking}>
                    {driveChecking ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />}
                    ทดสอบการเชื่อมต่อ
                  </Button>
                  {driveStatus && (
                    driveStatus.ok ? (
                      <Badge className="border-green-200 bg-green-100 text-green-700">เชื่อมต่อสำเร็จ</Badge>
                    ) : (
                      <Badge className="border-red-200 bg-red-100 text-red-700">เชื่อมต่อไม่สำเร็จ</Badge>
                    )
                  )}
                </div>

                {driveStatus && (
                  <div className="space-y-1 rounded-lg border bg-slate-50 p-3 text-sm">
                    {driveStatus.ok ? (
                      <>
                        <p><span className="text-slate-500">โฟลเดอร์กลาง:</span> {driveStatus.rootFolderName} <span className="text-xs text-slate-400">({driveStatus.rootFolderId})</span></p>
                        <p><span className="text-slate-500">Service Account:</span> {driveStatus.clientEmail}</p>
                        <p><span className="text-slate-500">โฟลเดอร์ย่อย:</span> {driveStatus.folderCount ?? 0}</p>
                        <p><span className="text-slate-500">แหล่งที่มาของการตั้งค่า:</span> {driveStatus.configSource === 'settings' ? 'จากระบบ (Firestore)' : 'จาก Environment Variable'}</p>
                      </>
                    ) : (
                      <p className="text-red-600">{driveStatus.error}</p>
                    )}
                  </div>
                )}

                <p className="text-xs text-slate-500">รองรับ PDF, JPG, JPEG, PNG • สูงสุด 10 MB/ไฟล์ • 5 ไฟล์/Memo</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><FolderPlus className="h-4 w-4" />โฟลเดอร์ตามแผนก</CardTitle>
                <CardDescription>ผู้สร้าง Memo แผนกใด ไฟล์แนบจะถูกเก็บในโฟลเดอร์ของแผนกนั้น (ถ้าไม่มีจะเก็บที่โฟลเดอร์กลาง)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid items-end gap-3 md:grid-cols-[1fr_1fr_auto]">
                  <div>
                    <Label className="text-xs">แผนก</Label>
                    <Select value={newDriveDepartment} onValueChange={setNewDriveDepartment}>
                      <SelectTrigger>
                        <SelectValue placeholder="เลือกแผนก" />
                      </SelectTrigger>
                      <SelectContent>
                        {(settings?.departmentOptions || []).map((dept) => (
                          <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">ชื่อโฟลเดอร์บน Drive (เว้นว่าง = ใช้ชื่อแผนก)</Label>
                    <Input
                      value={newDriveFolderName}
                      onChange={(e) => setNewDriveFolderName(e.target.value)}
                      placeholder="เช่น IT"
                    />
                  </div>
                  <Button onClick={handleCreateDriveFolder} disabled={driveFolderSaving}>
                    {driveFolderSaving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
                    สร้างโฟลเดอร์
                  </Button>
                </div>

                {driveFolderError && <p className="text-sm text-red-600">{driveFolderError}</p>}

                <div className="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[180px] max-sm:w-auto">แผนก</TableHead>
                        <TableHead>โฟลเดอร์</TableHead>
                        <TableHead className="hidden md:table-cell">Drive Folder ID</TableHead>
                        <TableHead className="w-[70px]" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {driveFolders.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="py-6 text-center text-slate-500">
                            ยังไม่มีโฟลเดอร์ — ไฟล์แนบจะถูกเก็บที่โฟลเดอร์กลาง
                          </TableCell>
                        </TableRow>
                      ) : (
                        driveFolders.map((folder) => (
                          <TableRow key={folder.id}>
                            <TableCell className="font-medium">{folder.department}</TableCell>
                            <TableCell>{folder.name}</TableCell>
                            <TableCell className="font-mono text-xs text-slate-500 hidden md:table-cell">{folder.driveFolderId}</TableCell>
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-red-500 hover:bg-red-50 hover:text-red-600"
                                onClick={() => handleRemoveDriveFolder(folder.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* My Memo button visibility */}
        <TabsContent value="memo-list">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ListChecks className="h-4 w-4" />ปุ่มในหน้า My Memo</CardTitle>
              <CardDescription>เปิด/ปิดปุ่มที่แสดงในรายการ Memo — ปุ่ม &quot;สร้าง Memo ใหม่&quot; แสดงเสมอ</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {MEMO_LIST_BUTTONS.map((item) => {
                const enabled = settings.memoListButtons?.[item.key] !== false;
                return (
                  <div key={item.key} className="flex items-center justify-between gap-4 rounded-lg border p-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{item.label}</p>
                      <p className="text-xs text-slate-500">{item.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettings((prev) => ({
                        ...prev,
                        memoListButtons: { ...(prev.memoListButtons || {}), [item.key]: !enabled },
                      }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${enabled ? 'bg-green-600' : 'bg-slate-300'}`}
                      title={enabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>
                );
              })}
              <div className="flex justify-end">
                <Button onClick={handleSaveMemoListButtons} disabled={saving}>
                  {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
                  บันทึก
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Templates */}
        <TabsContent value="templates">
          {editingSectionsFor ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div className="flex items-center gap-3">
                  <Button variant="ghost" size="icon" onClick={() => setEditingSectionsFor(null)}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <div>
                    <CardTitle>จัดการ Sections</CardTitle>
                    <CardDescription>{editingSectionsFor.name || 'เทมเพลตไม่มีชื่อ'} — {sectionFields.length} sections</CardDescription>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={() => setEditingSectionsFor(null)}>ยกเลิก</Button>
                  <Button onClick={handleSaveSections} disabled={sectionSaving}>
                    <Save className="mr-2 h-4 w-4" />
                    {sectionSaving ? 'กำลังบันทึก...' : 'บันทึก Sections'}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {SECTION_TYPES.map((item) => (
                    <Button
                      key={item.value}
                      variant="outline"
                      size="sm"
                      onClick={() => addSection(item.value)}
                    >
                      <Plus className="mr-1 h-3 w-3" />
                      {item.label}
                    </Button>
                  ))}
                </div>

                {sectionFields.length === 0 && (
                  <div className="rounded-lg border-2 border-dashed p-8 text-center text-slate-500">
                    <p className="text-sm">ยังไม่มี Section — เลือกประเภท Section ด้านบนเพื่อเพิ่ม</p>
                  </div>
                )}

                <div className="space-y-3">
                  {sectionFields.map((field, i) => {
                    const isProtected = field.type === 'form_row' || field.type === 'company_header';
                    return (
                      <div key={field.id} className="relative group">
                        {!isProtected && (
                          <div className="absolute top-2 right-2 z-10 flex items-center gap-1 rounded-md border bg-white/90 p-1 shadow-sm">
                            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveSectionUp(i)} disabled={i === 0}>
                              <ChevronUp className="h-4 w-4" />
                            </Button>
                            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveSectionDown(i)} disabled={i === sectionFields.length - 1}>
                              <ChevronDown className="h-4 w-4" />
                            </Button>
                            <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-600" onClick={() => removeSection(i)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingSectionIndex(i)}>
                              <Settings className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                        {isProtected && (
                          <div className="absolute top-2 right-2 z-10">
                            <span className="text-xs bg-slate-100 text-slate-500 px-2 py-1 rounded border">
                              {field.type === 'form_row' ? 'ควบคุมโดยช่องกรอกข้อมูล' : 'ระบบ'}
                            </span>
                          </div>
                        )}
                        <SectionRenderer
                          field={field}
                          readonly
                          typography={editingSectionsFor?.typography}
                          templateFields={sectionFields}
                          value={
                            field.type === 'body_text'
                              ? ((field.fieldConfig as { defaultValue?: string } | undefined)?.defaultValue ?? '')
                              : undefined
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between max-sm:flex-col max-sm:items-stretch max-sm:gap-2">
                <div><CardTitle>เทมเพลต Memo</CardTitle><CardDescription>จัดการเทมเพลตสำหรับสร้าง Memo</CardDescription></div>
                <Button onClick={handleCreateTemplate} className="max-sm:w-full"><Plus className="mr-2 h-4 w-4" />สร้างเทมเพลตใหม่</Button>
              </CardHeader>
              <CardContent className="space-y-6">
                {templates.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-slate-700">เลือกเทมเพลตที่ต้องการตั้งค่า</p>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {templates.map((t) => {
                        const active = t.id === selectedSettingsTemplateId;
                        const fixedCount = (t.fixedCheckerIds || []).length;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveTemplateSettingsId(t.id)}
                            className={`rounded-lg border p-3 text-left transition-colors ${
                              active
                                ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/10'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <FileText
                                className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-slate-900' : 'text-slate-400'}`}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="break-words text-sm font-semibold text-slate-900">
                                  {t.name || 'ไม่มีชื่อ'}
                                </p>
                                {t.description && (
                                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{t.description}</p>
                                )}
                                <p className="mt-1 text-[11px] text-slate-400">
                                  {fixedCount > 0 ? `ผู้ตรวจสอบประจำ ${fixedCount} คน` : 'ไม่ได้ตั้งผู้ตรวจสอบประจำ'}
                                </p>
                              </div>
                              {active && (
                                <span className="shrink-0 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white">
                                  กำลังตั้งค่า
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {templates.filter((t) => t.id === selectedSettingsTemplateId).map((t) => (
                  <div key={t.id} className="overflow-hidden rounded-xl border-2 border-slate-300 bg-white shadow-sm">
                    {/* Template header */}
                    <div className="flex items-center justify-between p-4 bg-slate-50 border-b max-sm:flex-col max-sm:items-stretch max-sm:gap-2">
                      <div className="flex items-center gap-3">
                        <FileText className="h-5 w-5 text-slate-500" />
                        <div>
                          <h4 className="font-semibold text-slate-900">{t.name || <span className="text-slate-400 italic">ไม่มีชื่อ</span>}</h4>
                          {t.description && <p className="text-xs text-slate-500">{t.description}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 max-sm:flex-wrap">
                        <Button variant="ghost" size="sm" className="max-sm:flex-1" onClick={() => handleEditTemplate(t)}>
                          <Pencil className="h-3.5 w-3.5 mr-1" />แก้ไขชื่อ
                        </Button>
                        <Button variant="ghost" size="sm" className="max-sm:flex-1" onClick={() => handleOpenSections(t)}>
                          <Settings className="h-3.5 w-3.5 mr-1" />Sections
                        </Button>
                        <Button variant="ghost" size="sm" className="max-sm:flex-1" onClick={() => handleDuplicateTemplate(t)}>
                          <Copy className="h-3.5 w-3.5 mr-1" />คัดลอก
                        </Button>
                        <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-600 max-sm:flex-1" onClick={() => handleDeleteTemplate(t.id)}>
                          <Trash2 className="h-3.5 w-3.5 mr-1" />ลบ
                        </Button>
                      </div>
                    </div>

                    {/* Fixed checkers */}
                    <div className="p-4 border-b">
                      <div className="mb-2">
                        <h5 className="text-sm font-semibold text-slate-700">ผู้ตรวจสอบประจำเทมเพลต (Fixed Checkers)</h5>
                        <p className="text-xs text-slate-500">
                          แสดงอัตโนมัติในตารางอนุมัติตามลำดับด้านล่าง (ไม่ต้องเลือกตอนสร้าง Memo)
                        </p>
                      </div>
                      <div className="space-y-2">
                        {(t.fixedCheckerIds || []).length === 0 ? (
                          <p className="text-xs italic text-slate-400">ยังไม่มีผู้ตรวจสอบประจำ</p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {(t.fixedCheckerIds || []).map((uid, idx, arr) => {
                              const u = users.find((usr) => usr.id === uid);
                              return (
                                <span
                                  key={uid}
                                  className="inline-flex items-center gap-1 rounded border bg-slate-50 px-2 py-1 text-xs text-slate-800"
                                >
                                  <span className="font-semibold">{idx + 1}.</span>
                                  {u?.displayName || uid}
                                  {u?.department ? <span className="text-slate-500">({u.department})</span> : null}
                                  <button
                                    type="button"
                                    className="px-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                                    title="เลื่อนขึ้น"
                                    disabled={idx === 0}
                                    onClick={() => {
                                      const next = [...arr];
                                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                      updateFixedCheckers(t, next);
                                    }}
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    className="px-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                                    title="เลื่อนลง"
                                    disabled={idx === arr.length - 1}
                                    onClick={() => {
                                      const next = [...arr];
                                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                      updateFixedCheckers(t, next);
                                    }}
                                  >
                                    ↓
                                  </button>
                                  <button
                                    type="button"
                                    className="px-1 text-red-500 hover:text-red-700"
                                    title="ลบ"
                                    onClick={() => updateFixedCheckers(t, arr.filter((id) => id !== uid))}
                                  >
                                    ×
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        )}
                        <select
                          className="h-9 w-full max-w-sm rounded-md border border-slate-300 bg-white px-3 text-sm"
                          value=""
                          onChange={(e) => {
                            const uid = e.target.value;
                            if (!uid) return;
                            updateFixedCheckers(t, [...(t.fixedCheckerIds || []), uid]);
                            e.target.value = '';
                          }}
                        >
                          <option value="">เพิ่มผู้ตรวจสอบ...</option>
                          {users
                            .filter((usr) => !(t.fixedCheckerIds || []).includes(usr.id))
                            .slice()
                            .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '', 'th'))
                            .map((usr) => (
                              <option key={usr.id} value={usr.id}>
                                {usr.displayName}
                                {usr.department ? ` (${usr.department})` : ''}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    {/* หัวข้อบริษัท (company_header) */}
                    <div className="p-4 border-b">
                      <div className="flex items-center justify-between mb-3">
                        <h5 className="text-sm font-semibold text-slate-700">หัวข้อบริษัท (MEMORANDUM)</h5>
                        {editingHeaderTemplateId !== t.id ? (
                          <Button variant="ghost" size="sm" onClick={() => handleEditHeader(t)}>
                            <Pencil className="h-3.5 w-3.5 mr-1" />แก้ไข
                          </Button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => setEditingHeaderTemplateId(null)}>ยกเลิก</Button>
                            <Button size="sm" onClick={handleSaveHeader} disabled={headerSaving}>
                              <Save className="h-3.5 w-3.5 mr-1" />{headerSaving ? 'กำลังบันทึก...' : 'บันทึก'}
                            </Button>
                          </div>
                        )}
                      </div>

                      {editingHeaderTemplateId === t.id ? (
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <Label>รูปแบบหัวกระดาษ</Label>
                            <select
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                              value={editingHeader.headerStyle}
                              onChange={(e) =>
                                setEditingHeader({
                                  ...editingHeader,
                                  headerStyle: e.target.value === 'simple' ? 'simple' : 'letterhead',
                                })
                              }
                            >
                              <option value="letterhead">Memo แบบเดิม (โลโก้ + ชื่อบริษัท + กล่อง MEMO No.)</option>
                              <option value="simple">แบบฟอร์ม (โลโก้ + ชื่อเรื่องกึ่งกลาง)</option>
                            </select>
                          </div>
                          {editingHeader.headerStyle === 'simple' && (
                            <div className="space-y-3">
                              <div className="space-y-1">
                                <Label>ชื่อเรื่องกลางเอกสาร</Label>
                                <Input
                                  placeholder="ชื่อเรื่องกลางเอกสาร"
                                  value={editingHeader.documentTitle}
                                  onChange={(e) =>
                                    setEditingHeader({ ...editingHeader, documentTitle: e.target.value })
                                  }
                                />
                              </div>
                              <div className="space-y-1">
                                <Label>บรรทัดรองใต้ชื่อเรื่อง (ไม่บังคับ)</Label>
                                <Textarea
                                  rows={2}
                                  placeholder="คำอธิบาย / บรรทัดรอง"
                                  value={editingHeader.documentSubtitle}
                                  onChange={(e) =>
                                    setEditingHeader({ ...editingHeader, documentSubtitle: e.target.value })
                                  }
                                />
                              </div>
                            </div>
                          )}
                          <div className="space-y-1">
                            <Label>URL โลโก้</Label>
                            <Input
                              placeholder="https://..."
                              value={editingHeader.logoUrl}
                              onChange={(e) => setEditingHeader({ ...editingHeader, logoUrl: e.target.value })}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
                            <div className="space-y-1">
                              <Label>ชื่อบริษัท (อังกฤษ, แถบบน)</Label>
                              <Input
                                placeholder="Digital Factory Company Limited"
                                value={editingHeader.companyName}
                                onChange={(e) => setEditingHeader({ ...editingHeader, companyName: e.target.value })}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label>ชื่อบริษัท (ไทย, ในกล่อง MEMORANDUM)</Label>
                              <Input
                                placeholder="บริษัท ดิจิทัล แฟคตอรี่ จำกัด (สำนักงานใหญ่)"
                                value={editingHeader.companyNameTh}
                                onChange={(e) => setEditingHeader({ ...editingHeader, companyNameTh: e.target.value })}
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <Label>หัวข้อ MEMORANDUM (เว้นว่าง = ซ่อน)</Label>
                            <Input
                              placeholder="MEMORANDUM"
                              value={editingHeader.memorandumTitle}
                              onChange={(e) => setEditingHeader({ ...editingHeader, memorandumTitle: e.target.value })}
                            />
                          </div>
                          <TypographyEditor
                            value={editingHeaderTypo}
                            onChange={setEditingHeaderTypo}
                            showReset
                          />
                          <div className="space-y-1">
                            <Label>ที่อยู่ (บรรทัดละ 1 บรรทัด)</Label>
                            <Textarea
                              rows={3}
                              placeholder={'อาคารโอลิมเปียไทยทาวเวอร์ ชั้น 4 เลขที่ 444\nถนนรัชดาภิเษก แขวงสามเสนนอก\nเขตห้วยขวาง กรุงเทพมหานคร 10310'}
                              value={editingHeader.addressText}
                              onChange={(e) => setEditingHeader({ ...editingHeader, addressText: e.target.value })}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
                            <div className="space-y-1">
                              <Label>ป้าย MEMO NO.</Label>
                              <Input value={editingHeader.memoNoLabel} onChange={(e) => setEditingHeader({ ...editingHeader, memoNoLabel: e.target.value })} />
                            </div>
                            <div className="space-y-1">
                              <Label>ป้าย REF. NO.</Label>
                              <Input value={editingHeader.refNoLabel} onChange={(e) => setEditingHeader({ ...editingHeader, refNoLabel: e.target.value })} />
                            </div>
                            <div className="space-y-1">
                              <Label>ป้าย Quotation</Label>
                              <Input value={editingHeader.quotationLabel} onChange={(e) => setEditingHeader({ ...editingHeader, quotationLabel: e.target.value })} />
                            </div>
                            <div className="space-y-1">
                              <Label>ป้าย Job</Label>
                              <Input value={editingHeader.jobNoLabel} onChange={(e) => setEditingHeader({ ...editingHeader, jobNoLabel: e.target.value })} />
                            </div>
                            <div className="space-y-1">
                              <Label>ป้าย DATE</Label>
                              <Input value={editingHeader.dateLabel} onChange={(e) => setEditingHeader({ ...editingHeader, dateLabel: e.target.value })} />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {(() => {
                            const headerField = (t.fields || []).find((f) => f.type === 'company_header');
                            const config = (headerField?.fieldConfig || {}) as Record<string, unknown>;
                            const addressLines = (config.addressLines as string[]) || [];
                            if (config.headerStyle === 'simple') {
                              return (
                                <div className="p-2 bg-slate-50 rounded border text-sm space-y-1">
                                  {(config.logoUrl as string) && (
                                    <div className="flex items-center gap-3">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={config.logoUrl as string} alt="logo" className="h-8 w-auto object-contain" />
                                    </div>
                                  )}
                                  <p className="text-center font-semibold text-slate-800">
                                    {(config.documentTitle as string) || <span className="italic text-slate-400">ยังไม่มีชื่อเรื่อง</span>}
                                  </p>
                                  <p className="text-center text-xs text-slate-500">
                                    {(config.documentSubtitle as string) || 'ไม่มีบรรทัดรอง'}
                                  </p>
                                </div>
                              );
                            }
                            return (
                              <div className="p-2 bg-slate-50 rounded border text-sm space-y-1">
                                {(config.logoUrl as string) && (
                                  <div className="flex items-center gap-3">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={config.logoUrl as string} alt="logo" className="h-8 w-auto object-contain" />
                                  </div>
                                )}
                                <p className="font-medium text-slate-700">{(config.memorandumTitle as string) ?? 'MEMORANDUM'}</p>
                                <p className="font-medium text-slate-700">{(config.companyName as string) || <span className="italic text-slate-400">ไม่มีชื่อบริษัท (อังกฤษ)</span>}</p>
                                <p className="font-medium text-slate-700">{(config.companyNameTh as string) || <span className="italic text-slate-400">ไม่มีชื่อบริษัท (ไทย)</span>}</p>
                                {addressLines.map((line, i) => (
                                  <p key={i} className="text-xs text-slate-500">{line}</p>
                                ))}
                                <p className="text-xs text-slate-400">
                                  ป้าย: {(config.memoNoLabel as string) || 'MEMO NO.'} / {(config.refNoLabel as string) || 'REF. NO.'} / {(config.quotationLabel as string) || 'Quotation'} / {(config.jobNoLabel as string) || 'Job'} / {(config.dateLabel as string) || 'DATE'}
                                </p>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>

                    {/* ช่องกรอกข้อมูล Memo (form_row fields) */}
                    <div className="p-4 border-b">
                      <div className="flex items-center justify-between mb-3">
                        <h5 className="text-sm font-semibold text-slate-700">ช่องกรอกข้อมูล Memo (ด้านซ้าย)</h5>
                        {editingFieldTemplateId !== t.id ? (
                          <Button variant="ghost" size="sm" onClick={() => handleEditFormFields(t)}>
                            <Pencil className="h-3.5 w-3.5 mr-1" />แก้ไข
                          </Button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => setEditingFieldTemplateId(null)}>ยกเลิก</Button>
                            <Button size="sm" onClick={handleSaveFormFields} disabled={fieldSaving}>
                              <Save className="h-3.5 w-3.5 mr-1" />{fieldSaving ? 'กำลังบันทึก...' : 'บันทึก'}
                            </Button>
                          </div>
                        )}
                      </div>

                      {editingFieldTemplateId === t.id ? (
                        <div className="space-y-2">
                          {editingFormFields.map((f, i) => (
                            <div key={i} className="p-3 border rounded-lg bg-white space-y-2">
                              <div className="flex items-center gap-2 max-sm:flex-wrap max-sm:items-stretch">
                                <div className="flex items-center gap-1">
                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => moveFormFieldUp(i)} disabled={i === 0}>
                                  <ChevronUp className="h-3 w-3" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => moveFormFieldDown(i)} disabled={i === editingFormFields.length - 1}>
                                  <ChevronDown className="h-3 w-3" />
                                </Button>
                              </div>
                              <Input
                                className="w-40 max-sm:w-full"
                                placeholder="Label (เช่น REF. No.)"
                                value={f.label}
                                onChange={(e) => updateFormField(i, { label: e.target.value })}
                              />
                              <Select value={f.type} onValueChange={(v) => updateFormField(i, { type: v })}>
                                <SelectTrigger className="w-28 max-sm:w-full"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="text">Text</SelectItem>
                                  <SelectItem value="textarea">Textarea</SelectItem>
                                  <SelectItem value="date">Date</SelectItem>
                                  <SelectItem value="time">Time</SelectItem>
                                  <SelectItem value="dropdown">Dropdown</SelectItem>
                                  <SelectItem value="user_dropdown">User Dropdown</SelectItem>
                                  <SelectItem value="user_multiselect">User Multiselect</SelectItem>
                                  <SelectItem value="auto_from">Auto: ชื่อ-นามสกุล</SelectItem>
                                  <SelectItem value="auto_dept">Auto: แผนก</SelectItem>
                                  <SelectItem value="auto_position">Auto: ตำแหน่ง</SelectItem>
                                  <SelectItem value="auto_username">Auto: รหัสพนักงาน</SelectItem>
                                </SelectContent>
                              </Select>
                              {f.type === 'dropdown' && (
                                <Select value={f.inputType || 'dropdown'} onValueChange={(v) => updateFormField(i, { inputType: v as 'text' | 'dropdown' })}>
                                  <SelectTrigger className="w-36 max-sm:w-full"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="dropdown">ดร็อปดาวน์</SelectItem>
                                    <SelectItem value="text">ช่องพิมพ์</SelectItem>
                                  </SelectContent>
                                </Select>
                              )}
                              {f.type === 'dropdown' && f.inputType !== 'text' && (
                                <div className="flex-1 space-y-1">
                                  <span className="text-xs text-slate-500">ตัวเลือกดรอปดาวน์ (แก้ไขที่หน้าตั้งค่าข้อมูลหลัก)</span>
                                  <div className="flex flex-wrap gap-1">
                                    {(Array.isArray(f.options) ? f.options : []).length === 0 && (
                                      <span className="text-xs text-slate-400 italic">ยังไม่มีตัวเลือก</span>
                                    )}
                                    {(Array.isArray(f.options) ? f.options : []).map((opt, oi) => (
                                      <span key={oi} className="inline-flex items-center bg-slate-100 border rounded px-2 py-0.5 text-xs text-slate-700">
                                        {opt}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              <Input
                                className="w-32 max-sm:w-full"
                                placeholder="Key"
                                value={f.name}
                                onChange={(e) => updateFormField(i, { name: e.target.value })}
                              />
                              <Select value={f.width || 'half'} onValueChange={(v) => updateFormField(i, { width: v as 'full' | 'half' })}>
                                <SelectTrigger className="w-28 max-sm:w-full"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="half">ครึ่งแถว</SelectItem>
                                  <SelectItem value="full">เต็มแถว</SelectItem>
                                </SelectContent>
                              </Select>
                              <Select
                                value={f.placement || 'fields'}
                                onValueChange={(v) => updateFormField(i, { placement: v as 'fields' | 'content' | 'approval' })}
                              >
                                <SelectTrigger className="w-44 max-sm:w-full"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="fields">แสดงในกล่องข้อมูล</SelectItem>
                                  <SelectItem value="content">แสดงในกล่องเนื้อหา</SelectItem>
                                  <SelectItem value="approval">แสดงเฉพาะตารางอนุมัติ</SelectItem>
                                </SelectContent>
                              </Select>
                              <button
                                type="button"
                                onClick={() => updateFormField(i, { required: !f.required })}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${f.required ? 'bg-red-500' : 'bg-slate-300'}`}
                                title={f.required ? 'บังคับกรอก' : 'ไม่บังคับ'}
                              >
                                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${f.required ? 'translate-x-6' : 'translate-x-1'}`} />
                              </button>
                              <span className="text-xs text-slate-500 w-12">{f.required ? 'บังคับ' : ''}</span>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-600" onClick={() => removeFormField(i)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                              </div>
                              <Input
                                className="w-full"
                                placeholder="Placeholder (ข้อความตัวอย่างในช่องกรอก)"
                                value={f.placeholder || ''}
                                onChange={(e) => updateFormField(i, { placeholder: e.target.value })}
                              />
                              <Input
                                className="w-full"
                                placeholder="คำอธิบาย (แสดงตอนสร้าง Memo ฝั่งซ้าย)"
                                value={f.description || ''}
                                onChange={(e) => updateFormField(i, { description: e.target.value })}
                              />
                              {f.type === 'date' && (
                                <label className="flex items-center gap-2 text-xs text-slate-600">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(f.prefillToday)}
                                    onChange={(e) => updateFormField(i, { prefillToday: e.target.checked })}
                                    className="h-4 w-4 rounded"
                                  />
                                  ค่าเริ่มต้น = วันนี้ (แก้ไขได้)
                                </label>
                              )}
                            </div>
                          ))}
                          <Button variant="outline" size="sm" onClick={addFormField}>
                            <Plus className="h-3.5 w-3.5 mr-1" />เพิ่มช่องกรอกข้อมูล
                          </Button>
                          <TypographyEditor
                            value={editingFormRowTypo}
                            onChange={setEditingFormRowTypo}
                            showReset
                          />
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {(() => {
                            const formRow = (t.fields || []).find((f) => f.type === 'form_row');
                            const config = (formRow?.fieldConfig || {}) as { fields?: Array<{ name: string; label: string; type: string; options?: string[]; required?: boolean; description?: string }> };
                            const fields = config.fields || [];
                            if (fields.length === 0) {
                              return <p className="text-xs text-slate-500 text-center py-2">ยังไม่มีช่องกรอกข้อมูล — กด &quot;แก้ไข&quot; เพื่อเพิ่ม</p>;
                            }
                            return fields.map((f, i) => (
                              <div key={i} className="p-2 bg-slate-50 rounded border text-sm space-y-1">
                                <div className="flex items-center gap-3 max-sm:flex-wrap">
                                <span className="font-medium text-slate-700 w-40 max-sm:w-auto">
                                  {f.label || <span className="italic text-slate-400">ไม่มี label</span>}
                                  {f.required && <span className="text-red-500 ml-1">*</span>}
                                </span>
                                <span className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded">{f.type === 'dropdown' && (f as Record<string, unknown>).inputType === 'text' ? 'text (from dropdown)' : f.type}</span>
                                {f.type === 'dropdown' && Array.isArray(f.options) && f.options.length > 0 && (
                                  <span className="text-xs text-slate-500 ml-1">({f.options.join(', ')})</span>
                                )}
                                {f.required && (
                                  <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded">บังคับ</span>
                                )}
                                <span className="text-xs text-slate-400 ml-auto">key: {f.name}</span>
                                </div>
                                {f.description && (
                                  <p className="text-xs text-slate-400 italic">{f.description}</p>
                                )}
                              </div>
                            ));
                          })()}
                        </div>
                      )}
                    </div>

                    {/* Sections list - all sections from template */}
                    <div className="p-4">
                      <div className="flex items-center justify-between mb-3 max-sm:flex-col max-sm:items-start max-sm:gap-1">
                        <h5 className="text-sm font-semibold text-slate-700">Sections ทั้งหมดใน Memo</h5>
                        <Button variant="ghost" size="sm" onClick={() => handleOpenSections(t)}>
                          <Settings className="h-3.5 w-3.5 mr-1" />แก้ไข Sections
                        </Button>
                      </div>
                      <div className="space-y-1">
                        {(t.fields || []).map((f, i) => {
                          const typeLabels: Record<string, string> = {
                            company_header: 'หัวข้อบริษัท',
                            section_title: '标题',
                            form_row: 'ฟอร์มกรอกข้อมูล',
                            body_text: 'เนื้อหา',
                            file_upload: 'แนบไฟล์',
                            checkbox_group: 'จุดประสงค์',
                            dropdown_select: 'เลือกรายการ',
                            approval_grid: 'ตารางอนุมัติ',
                          };
                          const isHidden = f.type === 'memo_type';
                          if (isHidden) return null;
                          const isProtected = f.type === 'form_row' || f.type === 'company_header';
                          return (
                            <div key={i} className={`flex flex-wrap items-center gap-3 rounded border p-2 text-sm ${isProtected ? 'border-blue-200 bg-blue-50' : 'bg-slate-50'}`}>
                              <span className="font-medium text-slate-700 w-48 max-sm:w-auto">{f.label || typeLabels[f.type] || f.type}</span>
                              <span className={`text-xs px-2 py-0.5 rounded ${isProtected ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-700'}`}>{typeLabels[f.type] || f.type}</span>
                              {f.type === 'form_row' && (() => {
                                const config = (f.fieldConfig || {}) as { fields?: Array<{ name: string; label: string }> };
                                const subFields = config.fields || [];
                                return (
                                  <span className="text-xs text-blue-600 ml-1">
                                    ({subFields.length} fields: {subFields.map((sf) => sf.label).join(', ')})
                                  </span>
                                );
                              })()}
                              {isProtected && (
                                <span className="text-xs text-blue-500 ml-auto">ควบคุมโดยช่องกรอกข้อมูล</span>
                              )}
                              {!isProtected && (
                                <span className="text-xs text-slate-400 ml-auto">key: {f.name}</span>
                              )}
                              {f.type === 'body_text' && (() => {
                                const cfg = (f.fieldConfig || {}) as { defaultValue?: string; readonly?: boolean };
                                const preview = (cfg.defaultValue || '').replace(/\s+/g, ' ').trim();
                                return (
                                  <div className="w-full space-y-1 border-t pt-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-medium text-slate-500">เนื้อหาที่ฟิก (Default Value)</span>
                                      {cfg.readonly && (
                                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-700">
                                          อ่านอย่างเดียว
                                        </span>
                                      )}
                                    </div>
                                    <p className="break-words text-xs leading-relaxed text-slate-600">
                                      {preview || <span className="italic text-slate-400">ยังไม่มีข้อความ</span>}
                                    </p>
                                  </div>
                                );
                              })()}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}

                {templates.length === 0 && (
                  <p className="text-center text-slate-500 py-8">ยังไม่มีเทมเพลต — กด &quot;สร้างเทมเพลตใหม่&quot; เพื่อเริ่มต้น</p>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Department heads */}
        <TabsContent value="department-heads">
          <Card>
            <CardHeader>
              <CardTitle>หัวหน้าแผนก (ตัวเลือกอัตโนมัติ)</CardTitle>
              <CardDescription>
                กำหนดแผนกที่จะแสดงเป็น checkbox ในฟอร์มสร้าง Memo และรายชื่อที่จะถูกเพิ่มเป็นผู้ตรวจอัตโนมัติ
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-lg border bg-slate-50 p-3">
                <button
                  type="button"
                  onClick={() => setShowAllDepartments((value) => !value)}
                  className="flex w-full items-start justify-between gap-2 text-left sm:cursor-default"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-700">แผนกทั้งหมด</p>
                    <p className="text-xs text-slate-500">
                      ตั้งค่าแล้ว {deptHeadRules.length} / {(settings.departmentOptions || []).length} แผนก
                    </p>
                  </div>
                  <ChevronDown
                    className={`mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition-transform sm:hidden ${showAllDepartments ? 'rotate-180' : ''}`}
                  />
                </button>

                <div className={`mt-2 space-y-2 ${showAllDepartments ? 'block' : 'hidden sm:block'}`}>
                  <Input
                    className="h-8"
                    placeholder="ค้นหาแผนก..."
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    {(settings.departmentOptions || [])
                      .filter((department) =>
                        department.toLowerCase().includes(departmentFilter.trim().toLowerCase())
                      )
                      .map((department) => {
                        const configured = deptHeadRules.some((rule) => rule.department === department);
                        return (
                          <div
                            key={department}
                            className="flex min-w-0 items-center justify-between gap-2 rounded-full border bg-white px-2 py-1 text-xs text-slate-700"
                          >
                            <span className="truncate">{department}</span>
                            {configured ? (
                              <Badge className="shrink-0 border-green-200 bg-green-100 text-green-700">ตั้งค่าแล้ว</Badge>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 shrink-0 px-2 text-xs"
                                onClick={() => addDeptHeadRule(department)}
                              >
                                + เพิ่ม
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    {(settings.departmentOptions || []).length === 0 && (
                      <p className="col-span-2 text-xs text-slate-500">ยังไม่มีแผนกในข้อมูลหลัก</p>
                    )}
                    {(settings.departmentOptions || []).length > 0 &&
                      (settings.departmentOptions || []).filter((department) =>
                        department.toLowerCase().includes(departmentFilter.trim().toLowerCase())
                      ).length === 0 && (
                        <p className="col-span-2 text-xs text-slate-500">ไม่พบแผนกที่ค้นหา</p>
                      )}
                  </div>
                </div>
              </div>

              {deptHeadRules.length === 0 && (
                <p className="rounded-lg border bg-slate-50 p-4 text-sm text-slate-600">
                  ยังไม่มีการตั้งค่า — กด &quot;เพิ่มแผนก&quot; เพื่อเริ่มต้น
                </p>
              )}

              {deptHeadRules.map((rule, index) => {
                const usedByOthers = new Set(
                  deptHeadRules.filter((_, i) => i !== index).map((r) => r.department)
                );
                const userSearch = (deptHeadSearch[rule.id] || '').trim().toLowerCase();
                const visibleUsers = users.filter((u) => {
                  if (!userSearch) return true;
                  return (
                    (u.displayName || '').toLowerCase().includes(userSearch) ||
                    (u.username || '').toLowerCase().includes(userSearch) ||
                    (u.department || '').toLowerCase().includes(userSearch)
                  );
                });
                return (
                  <div key={rule.id} className="space-y-3 rounded-lg border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-2 text-sm text-slate-700 max-sm:order-1">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) => updateDeptHeadRule(index, { enabled: e.target.checked })}
                          className="h-4 w-4 rounded"
                        />
                        เปิดใช้
                      </label>
                      <div className="w-44 max-sm:order-3 max-sm:w-full">
                        <Select
                          value={rule.department}
                          onValueChange={(value) =>
                            updateDeptHeadRule(index, {
                              department: value,
                              label: !rule.label || rule.label === rule.department ? value : rule.label,
                            })
                          }
                        >
                          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(settings.departmentOptions || []).map((department) => (
                              <SelectItem
                                key={department}
                                value={department}
                                disabled={usedByOthers.has(department)}
                              >
                                {department}{usedByOthers.has(department) ? ' (ตั้งค่าแล้ว)' : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Input
                        className="w-44 max-sm:order-4 max-sm:w-full"
                        placeholder="ชื่อที่แสดงบนฟอร์ม"
                        value={rule.label || ''}
                        onChange={(e) => updateDeptHeadRule(index, { label: e.target.value })}
                      />
                      <div className="ml-auto flex items-center gap-1 max-sm:order-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => moveDeptHeadRule(index, -1)}
                          disabled={index === 0}
                          title="เลื่อนขึ้น"
                        >
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => moveDeptHeadRule(index, 1)}
                          disabled={index === deptHeadRules.length - 1}
                          title="เลื่อนลง"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-red-500 hover:text-red-600"
                          onClick={() => removeDeptHeadRule(rule.id)}
                          title="ลบ"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">รายชื่อที่ถูกเพิ่มเป็นผู้ตรวจอัตโนมัติ</Label>
                      <Input
                        className="h-8"
                        placeholder="ค้นหาชื่อ / แผนก..."
                        value={deptHeadSearch[rule.id] || ''}
                        onChange={(e) =>
                          setDeptHeadSearch((prev) => ({ ...prev, [rule.id]: e.target.value }))
                        }
                      />
                      <div className="max-h-44 space-y-1 overflow-y-auto rounded border p-2">
                        {users.length === 0 && (
                          <p className="py-2 text-center text-xs text-slate-500">ยังไม่มีผู้ใช้</p>
                        )}
                        {users.length > 0 && visibleUsers.length === 0 && (
                          <p className="py-2 text-center text-xs text-slate-500">ไม่พบรายชื่อ</p>
                        )}
                        {visibleUsers.map((u) => (
                          <label key={u.id} className="flex items-center gap-2 text-sm text-slate-700">
                            <input
                              type="checkbox"
                              checked={rule.userIds.includes(u.id)}
                              onChange={() => toggleDeptHeadUser(index, u.id)}
                              className="h-4 w-4 rounded"
                            />
                            <span>{u.displayName}</span>
                            <span className="text-xs text-slate-400">{u.department || '-'}</span>
                          </label>
                        ))}
                      </div>
                      {rule.userIds.length === 0 && (
                        <p className="text-xs text-amber-600">
                          ยังไม่มีรายชื่อ — checkbox ของแผนกนี้จะถูกปิดในหน้าสร้าง Memo
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => addDeptHeadRule()}>
                  <Plus className="mr-1 h-4 w-4" />เพิ่มแผนก
                </Button>
                <Button onClick={handleSaveDepartmentHeads} disabled={saving}>
                  <Save className="mr-1 h-4 w-4" />{saving ? 'กำลังบันทึก...' : 'บันทึก'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Announcement */}
        <TabsContent value="announcement">
          <Card>
            <CardHeader>
              <CardTitle>ประกาศ</CardTitle>
              <CardDescription>ประกาศ 1 รายการ จะแสดงที่ไอคอนประกาศในหน้าผู้ใช้และหน้าแอดมิน</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label>หัวข้อ</Label>
                <Input
                  value={settings.announcement?.title || ''}
                  onChange={(e) => updateAnnouncement({ title: e.target.value })}
                  placeholder="หัวข้อประกาศ"
                />
              </div>
              <div className="space-y-1">
                <Label>เนื้อหา</Label>
                <Textarea
                  rows={5}
                  value={settings.announcement?.content || ''}
                  onChange={(e) => updateAnnouncement({ content: e.target.value })}
                  placeholder="รายละเอียดประกาศ..."
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>วันที่ลงประกาศ</Label>
                  <Input
                    type="date"
                    value={settings.announcement?.date || ''}
                    onChange={(e) => updateAnnouncement({ date: e.target.value })}
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.announcement?.enabled)}
                      onChange={(e) => {
                        if (
                          e.target.checked &&
                          (!settings.announcement?.title.trim() || !settings.announcement?.content.trim())
                        ) {
                          alert('กรุณากรอกหัวข้อและเนื้อหาก่อนเปิดประกาศ');
                          return;
                        }
                        updateAnnouncement({ enabled: e.target.checked });
                      }}
                      className="h-4 w-4 rounded"
                    />
                    เปิดประกาศ
                  </label>
                </div>
              </div>

              <div className="space-y-1 rounded-lg border bg-slate-50 p-3">
                <p className="text-xs font-medium text-slate-500">ตัวอย่าง</p>
                <p className="text-sm font-semibold text-slate-900">
                  {settings.announcement?.title?.trim() || 'ยังไม่มีหัวข้อ'}
                </p>
                {settings.announcement?.date && (
                  <p className="text-xs text-slate-500">
                    ลงประกาศ: {new Date(`${settings.announcement.date}T00:00:00`).toLocaleDateString('th-TH')}
                  </p>
                )}
                <p className="whitespace-pre-wrap break-words text-sm text-slate-700">
                  {settings.announcement?.content?.trim() || 'ยังไม่มีเนื้อหา'}
                </p>
                <p className="text-xs text-slate-400">
                  สถานะ: {settings.announcement?.enabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                </p>
              </div>

              <Button onClick={handleSaveAnnouncement} disabled={saving}>
                <Save className="mr-1 h-4 w-4" />{saving ? 'กำลังบันทึก...' : 'บันทึก'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Users */}
        <TabsContent value="users">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between max-sm:flex-col max-sm:items-stretch max-sm:gap-2">
              <div><CardTitle>จัดการผู้ใช้</CardTitle><CardDescription>เพิ่ม/แก้ไข/ลบ ผู้ใช้งานในระบบ</CardDescription></div>
              <div className="flex items-center gap-2 max-sm:w-full">
                <Button variant="outline" size="sm" onClick={() => setIsUserImportDialogOpen(true)} className="max-sm:flex-1"><FileSpreadsheet className="mr-1 h-3 w-3" />นำเข้าจากชีท</Button>
                <Button onClick={handleCreateUser} className="max-sm:flex-1"><Plus className="mr-2 h-4 w-4" />เพิ่มผู้ใช้ใหม่</Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-3 mb-4 max-sm:flex-col max-sm:items-stretch max-sm:gap-2">
                <Input
                  placeholder="ค้นหาชื่อ / รหัสพนักงาน / อีเมล..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full max-w-sm max-sm:max-w-none"
                />
                <Select value={userPositionFilter} onValueChange={setUserPositionFilter}>
                  <SelectTrigger className="w-48 max-sm:w-full" aria-label="กรองตามตำแหน่ง">
                    <SelectValue placeholder="ทุกตำแหน่ง" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ทุกตำแหน่ง</SelectItem>
                    {userPositionOptions.map((position) => (
                      <SelectItem key={position} value={position}>
                        {position}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={userDepartmentFilter} onValueChange={setUserDepartmentFilter}>
                  <SelectTrigger className="w-48 max-sm:w-full" aria-label="กรองตามแผนก">
                    <SelectValue placeholder="ทุกแผนก" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ทุกแผนก</SelectItem>
                    {userDepartmentOptions.map((department) => (
                      <SelectItem key={department} value={department}>
                        {department}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(userSearch.trim() || userPositionFilter !== 'all' || userDepartmentFilter !== 'all') && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setUserSearch('');
                      setUserPositionFilter('all');
                      setUserDepartmentFilter('all');
                    }}
                    className="text-slate-500 max-sm:w-full"
                  >
                    ล้างตัวกรอง
                  </Button>
                )}
                {selectedUserIds.size > 0 && (
                  <Button variant="destructive" size="sm" onClick={handleBulkDeleteUsers} className="max-sm:w-full">
                    <Trash2 className="h-4 w-4 mr-1" />ลบ {selectedUserIds.size} รายการ
                  </Button>
                )}
              </div>
              <div className="max-sm:hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded"
                        checked={selectedUserIds.size > 0 && selectedUserIds.size === filteredUsers.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedUserIds(new Set(filteredUsers.map((u) => u.id)));
                          } else {
                            setSelectedUserIds(new Set());
                          }
                        }}
                      />
                    </TableHead>
                    <TableHead>รหัสพนักงาน</TableHead><TableHead>ชื่อ</TableHead><TableHead>อีเมล</TableHead><TableHead>บทบาท</TableHead><TableHead>ตำแหน่ง</TableHead><TableHead>แผนก</TableHead><TableHead>สถานะ</TableHead><TableHead className="text-center">ผู้อนุมัติ</TableHead><TableHead className="w-24"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={11} className="py-6 text-center text-slate-500">
                        ไม่พบผู้ใช้
                      </TableCell>
                    </TableRow>
                  ) : (
                  filteredUsers.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded"
                          checked={selectedUserIds.has(u.id)}
                          onChange={() => setSelectedUserIds(toggleInSet(selectedUserIds, u.id))}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-sm">{u.username}</TableCell>
                      <TableCell className="font-medium">{u.displayName}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>{getRoleLabel(u.role)}</TableCell>
                      <TableCell>{u.position || '-'}</TableCell>
                      <TableCell>{u.department || '-'}</TableCell>
                      <TableCell>
                        {isUserOnline(u) ? (
                          <Badge className="border-green-200 bg-green-100 text-green-700">ออนไลน์</Badge>
                        ) : (
                          <span className="text-xs text-slate-500">
                            ออฟไลน์
                            {u.lastSeenAt ? ` (${formatRelativeTime(new Date(u.lastSeenAt))})` : ''}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleApprover(u)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${u.isApprover ? 'bg-green-600' : 'bg-slate-300'}`}
                        >
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${u.isApprover ? 'translate-x-6' : 'translate-x-1'}`} />
                        </button>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-1">
                          <Button variant="ghost" size="icon" onClick={() => handleEditUser(u)}><FileText className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="text-red-500" onClick={() => handleDeleteUser(u.id)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                  )}
                </TableBody>
              </Table>
              </div>

              {/* Mobile user cards (table is hidden below sm) */}
              <div className="space-y-2 sm:hidden">
                {filteredUsers.length === 0 && (
                  <div className="rounded-lg border bg-white p-6 text-center text-sm text-slate-500">
                    ไม่พบผู้ใช้
                  </div>
                )}
                {filteredUsers.map((u) => (
                    <div key={u.id} className="rounded-lg border p-3">
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 rounded"
                          checked={selectedUserIds.has(u.id)}
                          onChange={() => setSelectedUserIds(toggleInSet(selectedUserIds, u.id))}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900">{u.displayName}</p>
                          <p className="truncate font-mono text-xs text-slate-500">{u.username}</p>
                          <p className="truncate text-xs text-slate-500">{u.email}</p>
                        </div>
                        {isUserOnline(u) ? (
                          <Badge className="shrink-0 border-green-200 bg-green-100 text-green-700">ออนไลน์</Badge>
                        ) : (
                          <span className="shrink-0 text-xs text-slate-400">ออฟไลน์</span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1 truncate text-xs text-slate-500">
                        {getRoleLabel(u.role)}
                        <span className="truncate">· {u.department || '-'}</span>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-slate-600">
                          ผู้อนุมัติ
                          <button
                            type="button"
                            onClick={() => handleToggleApprover(u)}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${u.isApprover ? 'bg-green-600' : 'bg-slate-300'}`}
                          >
                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${u.isApprover ? 'translate-x-6' : 'translate-x-1'}`} />
                          </button>
                        </div>
                        <div className="flex items-center space-x-1">
                          <Button variant="ghost" size="icon" onClick={() => handleEditUser(u)}><FileText className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="text-red-500" onClick={() => handleDeleteUser(u.id)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Master Data - Positions & Departments */}
        <TabsContent value="master-data">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Positions */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div><CardTitle>ตำแหน่ง</CardTitle><CardDescription>จัดการรายการตำแหน่ง</CardDescription></div>
                <Button size="sm" onClick={() => { setNewItemField('position'); setNewItemValue(''); setNewItemError(''); setIsNewItemDialogOpen(true); }}><Plus className="mr-1 h-3 w-3" />เพิ่ม</Button>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3 mb-3">
                  <Input
                    placeholder="ค้นหาตำแหน่ง..."
                    value={positionSearch}
                    onChange={(e) => setPositionSearch(e.target.value)}
                    className="flex-1"
                  />
                  {selectedPositions.size > 0 && (
                    <Button variant="destructive" size="sm" onClick={() => handleBulkDeleteList('position', selectedPositions)}>
                      <Trash2 className="h-4 w-4 mr-1" />ลบ {selectedPositions.size} รายการ
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2 mb-2 px-1 text-xs text-slate-500">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded"
                    checked={selectedPositions.size > 0 && selectedPositions.size === (settings?.positionOptions || []).filter((opt) => !positionSearch || opt.toLowerCase().includes(positionSearch.toLowerCase())).length}
                    onChange={(e) => {
                      const visible = (settings?.positionOptions || []).filter((opt) => !positionSearch || opt.toLowerCase().includes(positionSearch.toLowerCase()));
                      if (e.target.checked) setSelectedPositions(new Set(visible));
                      else setSelectedPositions(new Set());
                    }}
                  />
                  <span>เลือกทั้งหมด</span>
                </div>
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {(settings?.positionOptions || [])
                    .filter((opt) => !positionSearch || opt.toLowerCase().includes(positionSearch.toLowerCase()))
                    .sort((a, b) => a.localeCompare(b, 'th'))
                    .map((opt) => (
                      <div key={opt} className="flex items-center justify-between border rounded-md px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded"
                            checked={selectedPositions.has(opt)}
                            onChange={() => setSelectedPositions(toggleInSet(selectedPositions, opt))}
                          />
                          <span className="text-sm">{opt}</span>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEditListItem('position', (settings?.positionOptions || []).indexOf(opt))}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleDeleteListItem('position', (settings?.positionOptions || []).indexOf(opt))}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                    ))}
                  {(settings?.positionOptions || []).filter((opt) => !positionSearch || opt.toLowerCase().includes(positionSearch.toLowerCase())).length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">ยังไม่มีข้อมูล</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Departments */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div><CardTitle>แผนก</CardTitle><CardDescription>จัดการรายการแผนก</CardDescription></div>
                <Button size="sm" onClick={() => { setNewItemField('department'); setNewItemValue(''); setNewItemError(''); setIsNewItemDialogOpen(true); }}><Plus className="mr-1 h-3 w-3" />เพิ่ม</Button>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3 mb-3">
                  <Input
                    placeholder="ค้นหาแผนก..."
                    value={departmentSearch}
                    onChange={(e) => setDepartmentSearch(e.target.value)}
                    className="flex-1"
                  />
                  {selectedDepartments.size > 0 && (
                    <Button variant="destructive" size="sm" onClick={() => handleBulkDeleteList('department', selectedDepartments)}>
                      <Trash2 className="h-4 w-4 mr-1" />ลบ {selectedDepartments.size} รายการ
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2 mb-2 px-1 text-xs text-slate-500">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded"
                    checked={selectedDepartments.size > 0 && selectedDepartments.size === (settings?.departmentOptions || []).filter((opt) => !departmentSearch || opt.toLowerCase().includes(departmentSearch.toLowerCase())).length}
                    onChange={(e) => {
                      const visible = (settings?.departmentOptions || []).filter((opt) => !departmentSearch || opt.toLowerCase().includes(departmentSearch.toLowerCase()));
                      if (e.target.checked) setSelectedDepartments(new Set(visible));
                      else setSelectedDepartments(new Set());
                    }}
                  />
                  <span>เลือกทั้งหมด</span>
                </div>
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {(settings?.departmentOptions || [])
                    .filter((opt) => !departmentSearch || opt.toLowerCase().includes(departmentSearch.toLowerCase()))
                    .sort((a, b) => a.localeCompare(b, 'th'))
                    .map((opt) => (
                      <div key={opt} className="flex items-center justify-between border rounded-md px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded"
                            checked={selectedDepartments.has(opt)}
                            onChange={() => setSelectedDepartments(toggleInSet(selectedDepartments, opt))}
                          />
                          <span className="text-sm">{opt}</span>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEditListItem('department', (settings?.departmentOptions || []).indexOf(opt))}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleDeleteListItem('department', (settings?.departmentOptions || []).indexOf(opt))}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                    ))}
                  {(settings?.departmentOptions || []).filter((opt) => !departmentSearch || opt.toLowerCase().includes(departmentSearch.toLowerCase())).length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">ยังไม่มีข้อมูล</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Client Specific */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div><CardTitle>Client Specific.</CardTitle><CardDescription>จัดการรายการตัวเลือก</CardDescription></div>
                <Button size="sm" onClick={() => { setNewItemField('clientSpecific'); setNewItemValue(''); setNewItemError(''); setIsNewItemDialogOpen(true); }}><Plus className="mr-1 h-3 w-3" />เพิ่ม</Button>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3 mb-3">
                  <Input placeholder="ค้นหา..." value={clientSpecificSearch} onChange={(e) => setClientSpecificSearch(e.target.value)} className="flex-1" />
                  {selectedClientSpecific.size > 0 && (
                    <Button variant="destructive" size="sm" onClick={() => handleBulkDeleteList('clientSpecific', selectedClientSpecific)}>
                      <Trash2 className="h-4 w-4 mr-1" />ลบ {selectedClientSpecific.size} รายการ
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2 mb-2 px-1 text-xs text-slate-500">
                  <input type="checkbox" className="h-4 w-4 rounded"
                    checked={selectedClientSpecific.size > 0 && selectedClientSpecific.size === (settings?.clientSpecificOptions || []).filter((opt) => !clientSpecificSearch || opt.toLowerCase().includes(clientSpecificSearch.toLowerCase())).length}
                    onChange={(e) => {
                      const visible = (settings?.clientSpecificOptions || []).filter((opt) => !clientSpecificSearch || opt.toLowerCase().includes(clientSpecificSearch.toLowerCase()));
                      if (e.target.checked) setSelectedClientSpecific(new Set(visible)); else setSelectedClientSpecific(new Set());
                    }} />
                  <span>เลือกทั้งหมด</span>
                </div>
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {(settings?.clientSpecificOptions || [])
                    .filter((opt) => !clientSpecificSearch || opt.toLowerCase().includes(clientSpecificSearch.toLowerCase()))
                    .sort((a, b) => a.localeCompare(b, 'th'))
                    .map((opt) => (
                      <div key={opt} className="flex items-center justify-between border rounded-md px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input type="checkbox" className="h-4 w-4 rounded" checked={selectedClientSpecific.has(opt)} onChange={() => setSelectedClientSpecific(toggleInSet(selectedClientSpecific, opt))} />
                          <span className="text-sm">{opt}</span>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEditListItem('clientSpecific', (settings?.clientSpecificOptions || []).indexOf(opt))}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleDeleteListItem('clientSpecific', (settings?.clientSpecificOptions || []).indexOf(opt))}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                    ))}
                  {(settings?.clientSpecificOptions || []).filter((opt) => !clientSpecificSearch || opt.toLowerCase().includes(clientSpecificSearch.toLowerCase())).length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">ยังไม่มีข้อมูล</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Vendor Specific */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div><CardTitle>Vendor Specific.</CardTitle><CardDescription>จัดการรายการตัวเลือก</CardDescription></div>
                <Button size="sm" onClick={() => { setNewItemField('vendorSpecific'); setNewItemValue(''); setNewItemError(''); setIsNewItemDialogOpen(true); }}><Plus className="mr-1 h-3 w-3" />เพิ่ม</Button>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3 mb-3">
                  <Input placeholder="ค้นหา..." value={vendorSpecificSearch} onChange={(e) => setVendorSpecificSearch(e.target.value)} className="flex-1" />
                  {selectedVendorSpecific.size > 0 && (
                    <Button variant="destructive" size="sm" onClick={() => handleBulkDeleteList('vendorSpecific', selectedVendorSpecific)}>
                      <Trash2 className="h-4 w-4 mr-1" />ลบ {selectedVendorSpecific.size} รายการ
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2 mb-2 px-1 text-xs text-slate-500">
                  <input type="checkbox" className="h-4 w-4 rounded"
                    checked={selectedVendorSpecific.size > 0 && selectedVendorSpecific.size === (settings?.vendorSpecificOptions || []).filter((opt) => !vendorSpecificSearch || opt.toLowerCase().includes(vendorSpecificSearch.toLowerCase())).length}
                    onChange={(e) => {
                      const visible = (settings?.vendorSpecificOptions || []).filter((opt) => !vendorSpecificSearch || opt.toLowerCase().includes(vendorSpecificSearch.toLowerCase()));
                      if (e.target.checked) setSelectedVendorSpecific(new Set(visible)); else setSelectedVendorSpecific(new Set());
                    }} />
                  <span>เลือกทั้งหมด</span>
                </div>
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {(settings?.vendorSpecificOptions || [])
                    .filter((opt) => !vendorSpecificSearch || opt.toLowerCase().includes(vendorSpecificSearch.toLowerCase()))
                    .sort((a, b) => a.localeCompare(b, 'th'))
                    .map((opt) => (
                      <div key={opt} className="flex items-center justify-between border rounded-md px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input type="checkbox" className="h-4 w-4 rounded" checked={selectedVendorSpecific.has(opt)} onChange={() => setSelectedVendorSpecific(toggleInSet(selectedVendorSpecific, opt))} />
                          <span className="text-sm">{opt}</span>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEditListItem('vendorSpecific', (settings?.vendorSpecificOptions || []).indexOf(opt))}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleDeleteListItem('vendorSpecific', (settings?.vendorSpecificOptions || []).indexOf(opt))}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                    ))}
                  {(settings?.vendorSpecificOptions || []).filter((opt) => !vendorSpecificSearch || opt.toLowerCase().includes(vendorSpecificSearch.toLowerCase())).length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">ยังไม่มีข้อมูล</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* DF Internal Affairs */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div><CardTitle>DF Internal Affairs.</CardTitle><CardDescription>จัดการรายการตัวเลือก</CardDescription></div>
                <Button size="sm" onClick={() => { setNewItemField('dfInternalAffairs'); setNewItemValue(''); setNewItemError(''); setIsNewItemDialogOpen(true); }}><Plus className="mr-1 h-3 w-3" />เพิ่ม</Button>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3 mb-3">
                  <Input placeholder="ค้นหา..." value={dfInternalSearch} onChange={(e) => setDfInternalSearch(e.target.value)} className="flex-1" />
                  {selectedDfInternal.size > 0 && (
                    <Button variant="destructive" size="sm" onClick={() => handleBulkDeleteList('dfInternalAffairs', selectedDfInternal)}>
                      <Trash2 className="h-4 w-4 mr-1" />ลบ {selectedDfInternal.size} รายการ
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2 mb-2 px-1 text-xs text-slate-500">
                  <input type="checkbox" className="h-4 w-4 rounded"
                    checked={selectedDfInternal.size > 0 && selectedDfInternal.size === (settings?.dfInternalAffairsOptions || []).filter((opt) => !dfInternalSearch || opt.toLowerCase().includes(dfInternalSearch.toLowerCase())).length}
                    onChange={(e) => {
                      const visible = (settings?.dfInternalAffairsOptions || []).filter((opt) => !dfInternalSearch || opt.toLowerCase().includes(dfInternalSearch.toLowerCase()));
                      if (e.target.checked) setSelectedDfInternal(new Set(visible)); else setSelectedDfInternal(new Set());
                    }} />
                  <span>เลือกทั้งหมด</span>
                </div>
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                  {(settings?.dfInternalAffairsOptions || [])
                    .filter((opt) => !dfInternalSearch || opt.toLowerCase().includes(dfInternalSearch.toLowerCase()))
                    .sort((a, b) => a.localeCompare(b, 'th'))
                    .map((opt) => (
                      <div key={opt} className="flex items-center justify-between border rounded-md px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input type="checkbox" className="h-4 w-4 rounded" checked={selectedDfInternal.has(opt)} onChange={() => setSelectedDfInternal(toggleInSet(selectedDfInternal, opt))} />
                          <span className="text-sm">{opt}</span>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEditListItem('dfInternalAffairs', (settings?.dfInternalAffairsOptions || []).indexOf(opt))}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleDeleteListItem('dfInternalAffairs', (settings?.dfInternalAffairsOptions || []).indexOf(opt))}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                    ))}
                  {(settings?.dfInternalAffairsOptions || []).filter((opt) => !dfInternalSearch || opt.toLowerCase().includes(dfInternalSearch.toLowerCase())).length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">ยังไม่มีข้อมูล</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Message Templates */}
      </Tabs>

      {/* Template Dialog (name + description) */}
      <Dialog open={isTemplateDialogOpen} onOpenChange={setIsTemplateDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{editingTemplate ? 'แก้ไขเทมเพลต Memo' : 'สร้างเทมเพลต Memo ใหม่'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>ชื่อเทมเพลต *</Label>
              <Input
                value={templateForm.name}
                onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
                placeholder="กรอกชื่อเทมเพลต"
                disabled={templateSaving}
              />
            </div>
            <div className="grid gap-2">
              <Label>คำอธิบาย</Label>
              <Textarea
                value={templateForm.description}
                onChange={(e) => setTemplateForm({ ...templateForm, description: e.target.value })}
                placeholder="รายละเอียดเพิ่มเติมของเทมเพลต (ไม่บังคับ)"
                rows={3}
                disabled={templateSaving}
              />
            </div>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded"
                checked={templateForm.allowCheckerApproverOverlap}
                onChange={(e) =>
                  setTemplateForm({ ...templateForm, allowCheckerApproverOverlap: e.target.checked })
                }
                disabled={templateSaving}
              />
              <span>
                อนุญาตให้ผู้ตรวจสอบและผู้อนุมัติเป็นคนเดียวกันได้
                <span className="block text-xs text-slate-500">
                  ใช้กับเทมเพลตที่ต้องการให้ผู้อนุมัติซ้ำกับผู้ตรวจสอบได้
                </span>
              </span>
            </label>
            {templateError && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {templateError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsTemplateDialogOpen(false)} disabled={templateSaving}>
              ยกเลิก
            </Button>
            <Button onClick={handleSaveTemplate} disabled={templateSaving}>
              {templateSaving ? 'กำลังบันทึก...' : 'บันทึก'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User Dialog */}
      <Dialog open={isUserDialogOpen} onOpenChange={setIsUserDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{editingUser ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้ใหม่'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {userFormError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-2 rounded-md">{userFormError}</div>
            )}
            <div className="grid gap-2"><Label>ชื่อ นามสกุล *</Label><Input value={userForm.displayName} onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })} placeholder="กรอกชื่อ นามสกุล" /></div>
            <div className="grid gap-2"><Label>ชื่อผู้ใช้ *</Label><Input value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} /></div>
            <div className="grid gap-2"><Label>รหัสผ่าน {!editingUser && '*'}</Label><Input type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} placeholder={editingUser ? 'ปล่อยว่างหากไม่ต้องการเปลี่ยน' : ''} /></div>
            <div className="grid gap-2"><Label>อีเมล *</Label><Input type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} /></div>
            <div className="grid gap-2">
              <Label>บทบาท</Label>
              <Select value={userForm.role} onValueChange={(v) => setUserForm({ ...userForm, role: v as User['role'] })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>ตำแหน่ง</Label>
              <SearchableSelect
                value={userForm.position}
                onChange={(v) => setUserForm({ ...userForm, position: v })}
                options={[...(settings?.positionOptions || [])].sort((a, b) => a.localeCompare(b, 'th'))}
                placeholder="เลือกตำแหน่ง"
              />
            </div>
            <div className="grid gap-2">
              <Label>แผนก</Label>
              <SearchableSelect
                value={userForm.department}
                onChange={(v) => setUserForm({ ...userForm, department: v })}
                options={[...(settings?.departmentOptions || [])].sort((a, b) => a.localeCompare(b, 'th'))}
                placeholder="เลือกแผนก"
              />
            </div>
            <div className="flex items-center gap-3">
              <Label>เป็นผู้อนุมัติ</Label>
              <button
                type="button"
                onClick={() => setUserForm({ ...userForm, isApprover: !userForm.isApprover })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${userForm.isApprover ? 'bg-green-600' : 'bg-slate-300'}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${userForm.isApprover ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUserDialogOpen(false)}>ยกเลิก</Button>
            <Button onClick={handleSaveUser} disabled={!userForm.email || !userForm.displayName}>บันทึก</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import users from Google Sheet Dialog */}
      {isUserImportDialogOpen && (
        <ImportSheetDialog
          open={isUserImportDialogOpen}
          onOpenChange={setIsUserImportDialogOpen}
          title="เชื่อมต่อ Google Sheet"
          subtitle="นำเข้ารายชื่อผู้ใช้ — ตำแหน่ง/แผนกจะเข้าดรอปดาวข้อมูลหลักอัตโนมัติ"
          config={settings?.sheetImportConfigs?.users}
          existingUsernames={users.map((u) => u.username)}
          existingPositions={settings?.positionOptions || []}
          existingDepartments={settings?.departmentOptions || []}
          onConfigSave={handleSaveUserSheetConfig}
          onImport={handleImportUsers}
        />
      )}

      {/* Add/Edit List Item Dialog */}
      <Dialog open={isNewItemDialogOpen} onOpenChange={(open) => { setIsNewItemDialogOpen(open); if (!open) { setEditingItemIndex(null); setNewItemValue(''); setNewItemError(''); } }}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>{editingItemIndex !== null ? 'แก้ไข' : 'เพิ่ม'}{newItemField === 'position' ? 'ตำแหน่ง' : newItemField === 'department' ? 'แผนก' : newItemField === 'clientSpecific' ? 'Client Specific' : newItemField === 'vendorSpecific' ? 'Vendor Specific' : 'DF Internal Affairs'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>ชื่อ</Label>
              {newItemError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-2 rounded-md">{newItemError}</div>
              )}
              <Input value={newItemValue} onChange={(e) => { setNewItemValue(e.target.value); setNewItemError(''); }} placeholder={`กรอกชื่อ${newItemField === 'position' ? 'ตำแหน่ง' : newItemField === 'department' ? 'แผนก' : 'ตัวเลือก'}`} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setIsNewItemDialogOpen(false); setEditingItemIndex(null); setNewItemValue(''); setNewItemError(''); }}>ยกเลิก</Button>
            <Button onClick={handleSaveListItem} disabled={!newItemValue.trim()}>บันทึก</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Test Email Dialog */}
      <Dialog open={isTestEmailDialogOpen} onOpenChange={setIsTestEmailDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>ทดสอบส่งอีเมล</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>อีเมลผู้รับ</Label>
              <Input
                type="email"
                placeholder="user@example.com"
                value={testEmailTo}
                onChange={(e) => { setTestEmailTo(e.target.value); setTestEmailResult(null); }}
                disabled={testEmailSending}
              />
            </div>
            {testEmailResult && (
              <div className={`flex items-start space-x-2 rounded-lg p-3 text-sm ${testEmailResult.success ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
                {testEmailResult.success ? (
                  <><CheckCircle className="mt-0.5 h-4 w-4 flex-shrink-0" /><span>ส่งอีเมลสำเร็จ! ตรวจสอบกล่องจดหมายของผู้รับ</span></>
                ) : (
                  <><XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" /><span>{testEmailResult.code && `[${testEmailResult.code}] `}{testEmailResult.error}</span></>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsTestEmailDialogOpen(false)} disabled={testEmailSending}>ปิด</Button>
            <Button onClick={handleTestEmail} disabled={!testEmailTo || testEmailSending}>
              {testEmailSending ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" />กำลังส่ง...</>
              ) : (
                <><Send className="mr-2 h-4 w-4" />ส่งทดสอบ</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Section Config Editor Dialog */}
      <Dialog open={editingSectionIndex !== null} onOpenChange={() => setEditingSectionIndex(null)}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>แก้ไข Section</DialogTitle>
          </DialogHeader>
          {editingSectionIndex !== null && sectionFields[editingSectionIndex] && (
            <div className="space-y-4">
              <div>
                <Label>ประเภท</Label>
                <div className="mt-1">
                  <Badge variant="secondary">
                    {SECTION_TYPES.find(s => s.value === sectionFields[editingSectionIndex].type)?.label || sectionFields[editingSectionIndex].type}
                  </Badge>
                </div>
              </div>
              <SectionConfigEditor
                field={sectionFields[editingSectionIndex]}
                onUpdate={(updates) => updateSection(editingSectionIndex, updates)}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingSectionIndex(null)}>ปิด</Button>
            <Button onClick={() => setEditingSectionIndex(null)}>ตกลง</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
