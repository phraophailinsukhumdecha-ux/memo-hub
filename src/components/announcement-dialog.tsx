'use client';

import React, { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { subscribeToSettings } from '@/lib/settings';
import { formatDateShort } from '@/utils/cn';
import type { Announcement } from '@/types';

interface AnnouncementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AnnouncementDialog({ open, onOpenChange }: AnnouncementDialogProps) {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  useEffect(() => {
    const unsub = subscribeToSettings((settings) => {
      setAnnouncement(settings.announcement || null);
    });
    return () => unsub();
  }, []);

  const hasAnnouncement = Boolean(
    announcement?.enabled && announcement.title.trim() && announcement.content.trim()
  );

  const displayDate = (() => {
    if (!announcement?.date) return '';
    const parsed = new Date(`${announcement.date}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? announcement.date : formatDateShort(parsed);
  })();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 max-sm:text-base">
            <Megaphone className="h-5 w-5 text-slate-700" />
            ประกาศ
          </DialogTitle>
        </DialogHeader>

        {hasAnnouncement ? (
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900">{announcement?.title}</h3>
            {displayDate && <p className="text-xs text-slate-500">ลงประกาศ: {displayDate}</p>}
            <div className="whitespace-pre-wrap break-words rounded-lg border bg-slate-50 p-3 text-sm text-slate-700">
              {announcement?.content}
            </div>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-slate-500">ยังไม่มีประกาศ</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>ปิด</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
