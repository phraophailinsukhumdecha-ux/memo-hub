'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Clock } from 'lucide-react';

interface TimeSelectProps {
  /** Time in `HH:mm` format, or an empty string. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

/** Accepts `H:mm`, `HH:mm`, `H.mm`, `HH.mm` and 3–4 digit `HHmm`. */
function parseTimeInput(raw: string): string | null {
  const text = raw.trim().replace(/\s+/g, '');
  if (!text) return '';
  let hourText = '';
  let minuteText = '';
  const sepMatch = text.match(/^(\d{1,2})[:.](\d{1,2})$/);
  if (sepMatch) {
    hourText = sepMatch[1];
    minuteText = sepMatch[2];
  } else {
    const compactMatch = text.match(/^(\d{1,2})(\d{2})$/);
    if (!compactMatch) return null;
    hourText = compactMatch[1];
    minuteText = compactMatch[2];
  }
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Single-field time input that supports both typing (e.g. `09:30`) and
 * picking from a smooth scrollable hour/minute panel.
 */
export function TimeSelect({ value, onChange, disabled, className }: TimeSelectProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [text, setText] = useState(value || '');
  const [invalid, setInvalid] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minuteListRef = useRef<HTMLDivElement>(null);
  const focusedRef = useRef(false);

  const [rawHour = '', rawMinute = ''] = value ? value.split(':') : [];
  const hour = HOURS.includes(rawHour) ? rawHour : '';
  const minute = MINUTES.includes(rawMinute) ? rawMinute : '';
  const displayValue = hour || minute ? `${hour || '00'}:${minute || '00'}` : '';

  // Keep the typed text in sync when the value changes from outside
  // (form reset, template change, etc.) while the user is not typing.
  useEffect(() => {
    if (!focusedRef.current) {
      setText(value || '');
      setInvalid(false);
    }
  }, [value]);

  useEffect(() => {
    if (open && containerRef.current && dropdownRef.current) {
      const btnRect = containerRef.current.getBoundingClientRect();
      const ddHeight = dropdownRef.current.offsetHeight;
      const spaceBelow = window.innerHeight - btnRect.bottom;
      setOpenUp(spaceBelow < ddHeight + 16 && btnRect.top > spaceBelow);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const scrollSelectedIntoView = () => {
      const scrollColumn = (column: HTMLDivElement | null) => {
        if (!column) return;
        const selected = column.querySelector('[data-selected="true"]') as HTMLElement | null;
        if (selected) {
          column.scrollTop = Math.max(0, selected.offsetTop - 60);
        }
      };
      scrollColumn(hourListRef.current);
      scrollColumn(minuteListRef.current);
    };
    const timer = setTimeout(scrollSelectedIntoView, 0);
    return () => clearTimeout(timer);
  }, [open]);

  const applyTime = (nextTime: string) => {
    setText(nextTime);
    setInvalid(false);
    onChange(nextTime);
  };

  const update = (nextHour: string, nextMinute: string) => {
    if (!nextHour && !nextMinute) {
      applyTime('');
      return;
    }
    applyTime(`${nextHour || '00'}:${nextMinute || '00'}`);
  };

  const commitTypedText = () => {
    const parsed = parseTimeInput(text);
    if (parsed === null) {
      // Revert invalid input to the last valid value.
      setText(value || '');
      setInvalid(false);
      return;
    }
    setText(parsed);
    setInvalid(false);
    if (parsed !== (value || '')) onChange(parsed);
  };

  return (
    <div className="relative" ref={containerRef}>
      <div
        className={`flex h-10 w-full items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm focus-within:outline-none focus-within:ring-2 focus-within:ring-ring ${
          invalid ? 'border-red-400 ring-1 ring-red-300' : 'border-input'
        } ${disabled ? 'cursor-not-allowed opacity-50' : ''} ${className || ''}`}
        onClick={() => {
          if (!disabled) inputRef.current?.focus();
        }}
      >
        <Clock className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          inputMode="text"
          autoComplete="off"
          disabled={disabled}
          value={text}
          placeholder="HH:mm"
          aria-label="เวลา (พิมพ์หรือเลือก)"
          onFocus={() => {
            focusedRef.current = true;
            if (!disabled) setOpen(true);
          }}
          onBlur={() => {
            focusedRef.current = false;
            commitTypedText();
          }}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            const parsed = parseTimeInput(next);
            if (parsed === null) {
              setInvalid(true);
              return;
            }
            setInvalid(false);
            if (parsed !== (value || '')) onChange(parsed);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitTypedText();
              setOpen(false);
              inputRef.current?.blur();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setText(value || '');
              setInvalid(false);
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          className="min-w-0 flex-1 cursor-text bg-transparent outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
        <button
          type="button"
          disabled={disabled}
          tabIndex={-1}
          title="เลือกเวลา"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => !v);
            inputRef.current?.focus();
          }}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open && (
        <div
          ref={dropdownRef}
          className={`absolute z-50 w-full min-w-[210px] overflow-hidden rounded-lg border bg-white shadow-lg ${
            openUp ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          <div className="flex items-center justify-between border-b px-3 py-2">
            <span className="text-xs font-medium text-slate-500">เลือกเวลา</span>
            <span className="text-sm font-semibold text-slate-900">{displayValue || '--:--'}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 p-2">
            <div>
              <p className="mb-1 text-center text-[11px] font-medium text-slate-400">ชั่วโมง</p>
              <div
                ref={hourListRef}
                className="relative max-h-52 overflow-y-auto overscroll-contain rounded-md border bg-slate-50/50 p-1"
              >
                {HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    data-selected={hour === h}
                    onClick={() => update(h, minute)}
                    className={`w-full rounded-md py-1.5 text-center text-sm transition-colors ${
                      hour === h
                        ? 'bg-slate-900 font-semibold text-white'
                        : 'text-slate-700 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-center text-[11px] font-medium text-slate-400">นาที</p>
              <div
                ref={minuteListRef}
                className="relative max-h-52 overflow-y-auto overscroll-contain rounded-md border bg-slate-50/50 p-1"
              >
                {MINUTES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    data-selected={minute === m}
                    onClick={() => update(hour, m)}
                    className={`w-full rounded-md py-1.5 text-center text-sm transition-colors ${
                      minute === m
                        ? 'bg-slate-900 font-semibold text-white'
                        : 'text-slate-700 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t px-2 py-2">
            <button
              type="button"
              onClick={() => applyTime('')}
              className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600"
            >
              ล้างค่า
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              ตกลง
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
