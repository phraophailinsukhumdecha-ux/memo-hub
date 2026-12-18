'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { MemoTemplate } from '@/types';

interface MemoTemplatePickerDialogProps {
  open: boolean;
  templates: MemoTemplate[];
  onOpenChange: (open: boolean) => void;
  onConfirm: (template: MemoTemplate) => void;
}

/** The original "Memo" template is always the default choice. */
function getDefaultTemplateId(templates: MemoTemplate[]): string {
  const preferred =
    templates.find((t) => t.id === 'tpl_purchasing') ||
    templates.find((t) => t.name === 'Memo' || t.name === 'Memo ทั่วไป');
  return preferred?.id || templates[0]?.id || '';
}

export function MemoTemplatePickerDialog({
  open,
  templates,
  onOpenChange,
  onConfirm,
}: MemoTemplatePickerDialogProps) {
  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedId(getDefaultTemplateId(templates));
    }
  }, [open, templates]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) || null,
    [templates, selectedId]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full min-w-0 grid-cols-1 overflow-x-hidden sm:max-w-md">
        <DialogHeader className="min-w-0">
          <DialogTitle>สร้าง Memo ใหม่</DialogTitle>
        </DialogHeader>
        <div className="w-full min-w-0 space-y-3 py-2">
          <div className="min-w-0 space-y-1">
            <Label>เลือกเทมเพลต</Label>
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger className="w-full min-w-0 overflow-hidden">
                <SelectValue placeholder="เลือกเทมเพลต" />
              </SelectTrigger>
              <SelectContent className="max-w-[calc(100vw-2rem)]">
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id} className="break-words">
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selectedTemplate?.description && (
            <p className="break-words text-xs text-slate-500">{selectedTemplate.description}</p>
          )}
          {templates.length === 0 && (
            <p className="text-sm text-slate-500">ยังไม่มีเทมเพลตให้เลือก</p>
          )}
        </div>
        <DialogFooter className="min-w-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              if (selectedTemplate) onConfirm(selectedTemplate);
            }}
            disabled={!selectedTemplate}
          >
            ยืนยัน
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
