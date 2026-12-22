'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { DayPicker, type DateRange, type DayButtonProps } from 'react-day-picker';
import { zhTW } from 'react-day-picker/locale';
import { format } from 'date-fns';
import { CalendarDays } from 'lucide-react';

type Props = {
  startDate: string;  // YYYY-MM-DD or ''
  endDate: string;    // YYYY-MM-DD or ''
  onSelect: (start: string, end: string) => void;
};

// Construct a local Date without UTC offset issues
function toDate(str: string): Date | undefined {
  if (!str) return undefined;
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatLabel(from?: Date, to?: Date): string {
  if (!from) return '請選擇預計停留日期';
  const f = (d: Date) => format(d, 'M月d日');
  if (!to) return `${f(from)} 起，選擇離開日期…`;
  return format(from, 'yyyy-MM-dd') === format(to, 'yyyy-MM-dd')
    ? `${f(from)}（當天往返）`
    : `${f(from)} — ${f(to)}`;
}

// Defined outside component to avoid reference identity churn on every render
function RangeDayButton({ modifiers, ...props }: DayButtonProps) {
  const base =
    'w-9 h-9 flex items-center justify-center rounded-full text-sm transition-colors focus:outline-none';
  let extra: string;

  if (modifiers.range_start || modifiers.range_end || modifiers.selected) {
    extra = 'bg-[#B85035] text-[#FAF8F4] hover:bg-[#9e422b] cursor-pointer';
  } else if (modifiers.range_middle) {
    extra = 'bg-transparent text-[#1E1D1A] hover:bg-[#F2EFE9] cursor-pointer rounded-none';
  } else if (modifiers.disabled) {
    extra = 'text-[#6E6A63]/40 cursor-not-allowed';
  } else if (modifiers.outside) {
    extra = 'text-[#6E6A63]/40 opacity-50 cursor-pointer';
  } else if (modifiers.today) {
    extra =
      'font-bold underline decoration-[#B85035] underline-offset-4 hover:bg-[#F2EFE9] cursor-pointer text-[#1E1D1A]';
  } else {
    extra = 'hover:bg-[#F2EFE9] text-[#1E1D1A] cursor-pointer';
  }

  return <button {...props} className={`${base} ${extra}`} />;
}

export default function DateRangePicker({ startDate, endDate, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  // In-progress range while calendar is actively open for picking.
  // When the picker is closed, we derive the range directly from props instead.
  const [pickerRange, setPickerRange] = useState<DateRange | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);

  // Authoritative range computed directly from props — always reflects the latest
  // store state, including external updates like auto-extension.
  const committedRange = useMemo<DateRange>(
    () => ({ from: toDate(startDate), to: toDate(endDate) }),
    [startDate, endDate],
  );

  // Calendar shows the in-progress pick while open; committed range otherwise.
  const range = open && pickerRange !== undefined ? pickerRange : committedRange;

  const closePicker = () => {
    setOpen(false);
    setPickerRange(undefined);
  };

  const openPicker = () => {
    // Initialise picker from the current committed range so the calendar
    // shows the correct selection on open.
    setPickerRange({ from: toDate(startDate), to: toDate(endDate) });
    setOpen(true);
  };

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closePicker();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleSelect = (r: DateRange | undefined, triggerDate: Date) => {
    // ── Same-day (round-trip) path ──────────────────────────────────────────
    // With min=1, re-clicking 'from' while 'to' is pending causes the library
    // to clear the selection (returns undefined). Treat as a deliberate
    // same-day round-trip selection.
    if (!r) {
      const d = format(triggerDate, 'yyyy-MM-dd');
      setPickerRange({ from: triggerDate, to: triggerDate });
      onSelect(d, d);
      setTimeout(() => closePicker(), 300);
      return;
    }

    setPickerRange(r);
    const { from, to } = r;

    if (!from) {
      onSelect('', '');
      return;
    }

    const fromStr = format(from, 'yyyy-MM-dd');
    const toStr   = to ? format(to, 'yyyy-MM-dd') : '';
    onSelect(fromStr, toStr);

    // ── Complete range path ─────────────────────────────────────────────────
    if (to) {
      setTimeout(() => closePicker(), 300);
    }
    // If only 'from' is set, calendar stays open for the second pick.
  };

  const hasSelection = !!range?.from;

  // Half-gradient on endpoint cells only applies to multi-day ranges.
  const hasMultiDay = !!(
    range?.from &&
    range?.to &&
    format(range.from, 'yyyy-MM-dd') !== format(range.to, 'yyyy-MM-dd')
  );

  const gradientR = '[background:linear-gradient(to_right,transparent_50%,#F2EFE9_50%)]';
  const gradientL = '[background:linear-gradient(to_left,transparent_50%,#F2EFE9_50%)]';

  return (
    <div ref={containerRef} className="relative w-full">
      {/* ── Trigger Button ── */}
      <button
        type="button"
        onClick={openPicker}
        className="w-full min-h-[44px] bg-[#FAF8F4] border border-[rgba(30,29,26,0.18)] rounded-[2px] px-4 py-2.5 text-left flex items-center gap-3 hover:border-[#B85035] transition-colors"
      >
        <CalendarDays size={16} className="text-[#6E6A63] shrink-0" />
        <span className={`text-sm font-editorial-mono ${hasSelection ? 'text-[#1E1D1A]' : 'text-[#6E6A63]'}`}>
          {formatLabel(range?.from, range?.to)}
        </span>
      </button>

      {/* ── Calendar Panel ── */}
      {open && (
        <div className="absolute top-full mt-2 left-0 z-50 max-w-[calc(100vw-2rem)]">
          <DayPicker
            mode="range"
            selected={range}
            onSelect={handleSelect}
            locale={zhTW}
            min={1}
            disabled={{ before: new Date() }}
            components={{ DayButton: RangeDayButton }}
            classNames={{
              root: 'bg-[#FAF8F4] p-5 rounded-[2px] shadow-lg border border-[rgba(30,29,26,0.15)] font-sans select-none',
              months: 'flex',
              month: '',
              month_caption: 'flex items-center justify-between mb-4',
              caption_label: 'text-sm font-semibold text-[#1E1D1A] tracking-wide',
              nav: 'flex items-center gap-1',
              button_previous:
                'w-9 h-9 flex items-center justify-center rounded-[2px] hover:bg-[#F2EFE9] text-[#6E6A63] hover:text-[#1E1D1A] transition-colors',
              button_next:
                'w-9 h-9 flex items-center justify-center rounded-[2px] hover:bg-[#F2EFE9] text-[#6E6A63] hover:text-[#1E1D1A] transition-colors',
              weekdays: 'flex',
              weekday:
                'w-9 h-8 flex items-center justify-center text-[11px] text-[#6E6A63] font-medium tracking-wider',
              weeks: '',
              week: 'flex mt-1',
              day: 'h-9 w-9 relative flex items-center justify-center',
              day_button: '',
              range_start: hasMultiDay ? gradientR : '',
              range_end:   hasMultiDay ? gradientL : '',
              range_middle: 'bg-[#F2EFE9]',
              outside: '',
              disabled: '',
              today: '',
            }}
          />
        </div>
      )}
    </div>
  );
}
