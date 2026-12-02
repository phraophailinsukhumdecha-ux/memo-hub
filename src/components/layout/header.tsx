'use client';

import React, { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { subscribeToSettings } from '@/lib/settings';
import { AnnouncementDialog } from '@/components/announcement-dialog';

interface HeaderProps {
  title?: string;
}

export function Header({ title = 'แดชบอร์ด' }: HeaderProps) {
  const [hasAnnouncement, setHasAnnouncement] = useState(false);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);

  useEffect(() => {
    const unsub = subscribeToSettings((settings) => {
      setHasAnnouncement(Boolean(settings.announcement?.enabled));
    });
    return () => unsub();
  }, []);

  return (
    <header className="flex h-14 items-center justify-between border-b bg-white px-6 max-sm:pl-14 max-sm:pr-3">
      <div className="flex items-center space-x-4">
        <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          className="relative h-9 w-9"
          onClick={() => setIsAnnouncementOpen(true)}
          title="ประกาศ"
        >
          <Megaphone className="h-4 w-4" />
          {hasAnnouncement && (
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
          )}
        </Button>
      </div>
      <AnnouncementDialog open={isAnnouncementOpen} onOpenChange={setIsAnnouncementOpen} />
    </header>
  );
}
