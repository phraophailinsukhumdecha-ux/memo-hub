'use client';

import React from 'react';

interface MemoTypeBadgeProps {
  label: string;
  className?: string;
}

/** Small pill that tells which template/type a memo belongs to. */
export function MemoTypeBadge({ label, className = '' }: MemoTypeBadgeProps) {
  return (
    <span
      title={label}
      className={`inline-flex max-w-[220px] items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 max-sm:max-w-[180px] ${className}`}
    >
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}
