'use client';

import { toast } from 'sonner';
import { useItineraryStore } from '@/store/useItineraryStore';
import { getDateMismatch, dateOnlyTaipei, formatDateZH, isSingleDayEvent } from '@/lib/eventUtils';
import { buildAgodaUrl, addOneDay } from '@/lib/agoda';
import type { Event } from '@/types';

export default function AddItineraryButton({ event }: { event: Event }) {
  const {
    plannedEvents, addEvent, removeEvent,
    tripStartDate, tripEndDate, setTripDates,
    setPendingJumpToDate,
  } = useItineraryStore();
  const isAdded = plannedEvents.some(e => e.id === event.id);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // 移除不受日期鎖限制
    if (isAdded) {
      removeEvent(event.id);
      toast('已從行程移除', { description: event.title });
      return;
    }

    // 日期防呆鎖：必須先設定出發日期才能加入行程
    if (!tripStartDate) {
      toast('請先設定在臺東的日期', {
        description: '選擇日期區間後，再將活動排入您的路線。',
      });
      document
        .getElementById('tour-date-filter')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    // ── Task 2: 展期邊界驗證 ─────────────────────────────────────────────────────
    const eventStartStr = dateOnlyTaipei(event.start_time);
    const rawEventEnd   = event.end_date ?? (event.end_time ? dateOnlyTaipei(event.end_time) : null);
    const eventEndStr   = rawEventEnd ?? eventStartStr;

    // 活動完全結束於行程開始前 → 阻擋
    if (eventEndStr < tripStartDate) {
      const startLabel = formatDateZH(eventStartStr);
      const endLabel   = eventEndStr !== eventStartStr ? ` - ${formatDateZH(eventEndStr)}` : '';
      toast(`選擇的日期不在該活動展演期間內 (${startLabel}${endLabel})`);
      return;
    }

    // 活動開始於行程結束後（多留幾天場景）→ 自動延長行程並提示住宿
    if (eventStartStr > tripEndDate) {
      setTripDates(tripStartDate, eventStartStr);
      addEvent(event);
      setPendingJumpToDate(eventStartStr);
      toast('此活動超出原定日期，已自動延長您的行程', {
        action: {
          label: '找住宿',
          onClick: () => window.open(buildAgodaUrl(tripStartDate, addOneDay(eventStartStr)), '_blank'),
        },
        duration: 6000,
      });
      return;
    }

    // ── Task 3: 週一休館防呆——單日活動活動日落在週一時阻擋 ────────────────────────────
    const MONDAY_CLOSED_VENUES = ['藝文中心', '美術館', '圖書館'] as const;
    if (isSingleDayEvent(event)) {
      const [ey, em, ed] = eventStartStr.split('-').map(Number);
      if (new Date(ey, em - 1, ed).getDay() === 1) {
        const closedVenue = MONDAY_CLOSED_VENUES.find(v => event.venue_name.includes(v));
        if (closedVenue) {
          toast(`注意：該場館 (${closedVenue}) 每週一休館，請選擇其他日期。`);
          return;
        }
      }
    }

    const mismatchDate = getDateMismatch(event, tripStartDate, tripEndDate);

    if (mismatchDate) {
      // 自動延長行程範圍
      const newStart = mismatchDate < tripStartDate ? mismatchDate : tripStartDate;
      const newEnd   = mismatchDate > tripEndDate   ? mismatchDate : tripEndDate;
      setTripDates(newStart, newEnd);
      addEvent(event);
      setPendingJumpToDate(mismatchDate);

      const dateLabel = formatDateZH(mismatchDate);
      toast('已自動延長您的行程', {
        description: `已新增至 ${dateLabel}。您多留了幾天，記得提早預訂住宿喔！`,
        action: {
          label: '查看推薦住宿',
          onClick: () => window.open(buildAgodaUrl(newStart, addOneDay(newEnd)), '_blank'),
        },
        duration: 6000,
      });
      return;
    }

    addEvent(event);
    toast('已加入我的路線', { description: event.title });
  };

  return (
    <button
      onClick={handleClick}
      className={`w-full min-h-[44px] py-2.5 px-4 text-sm font-medium tracking-wide rounded-[2px] transition-colors border ${
        isAdded
          ? 'border-[#B85035] bg-[#B85035] text-[#FAF8F4]'
          : 'border-[rgba(30,29,26,0.25)] text-[#1E1D1A] hover:border-[#B85035] hover:text-[#B85035] bg-[#FAF8F4]'
      }`}
    >
      {isAdded ? '已加入我的路線' : '加入我的路線'}
    </button>
  );
}
