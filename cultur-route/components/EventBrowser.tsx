'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import EventCard, { EventPoster } from '@/components/EventCard';
import AddItineraryButton from '@/components/AddItineraryButton';
import EventDetailModal from '@/components/EventDetailModal';
import DateRangePicker from '@/components/DateRangePicker';
import { CalendarX, MapPin, ArrowUpRight, Plus, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useItineraryStore } from '@/store/useItineraryStore';
import type { Event } from '@/types';
import {
  getDateMismatch,
  formatDateZH,
  formatDateMono,
  getEventDateStatus,
  isValidPosterUrl,
  dedupeEvents,
} from '@/lib/eventUtils';
import { buildAgodaUrl, addOneDay } from '@/lib/agoda';

const EventsMapDynamic = dynamic(() => import('@/components/EventsMap'), {
  ssr: false,
  loading: () => (
    <div className="h-full bg-[#F2EFE9] flex items-center justify-center text-[#6E6A63] text-sm">
      地圖載入中…
    </div>
  ),
});

function addDaysStr(yyyyMmDd: string, days: number): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getNextWeekend(todayStr: string): { start: string; end: string } {
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  const daysToSat = day === 6 ? 0 : (6 - day);
  const sat = addDaysStr(todayStr, daysToSat);
  const sun = addDaysStr(sat, 1);
  return { start: sat, end: sun };
}

export default function EventBrowser({ initialEvents }: { initialEvents: Event[] }) {
  const {
    tripStartDate: startDate,
    tripEndDate: endDate,
    setTripDates,
    plannedEvents,
    addTripDay,
    addEvent,
    removeEvent,
    setHoveredEventId,
    setPendingJumpToDate,
  } = useItineraryStore();

  const [isMounted, setIsMounted] = useState(false);
  const [viewMode, setViewMode] = useState<'all' | '演出' | '講座' | '展覽' | '工作坊'>('all');
  const [districtFilter, setDistrictFilter] = useState<'all' | 'city' | 'sea' | 'mountain' | 'south' | 'island'>('all');
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, true>>({});

  const handleImageError = useCallback((eventId: string) => {
    setBrokenImageIds(prev => (prev[eventId] ? prev : { ...prev, [eventId]: true }));
  }, []);

  const TODAY = useMemo(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }), []);
  const weekend = useMemo(() => getNextWeekend(TODAY), [TODAY]);
  const newYearPreset = useMemo(() => {
    const year = Number(TODAY.slice(0, 4));
    return { start: `${year}-12-31`, end: `${year + 1}-01-01` };
  }, [TODAY]);
  const lunarNewYearPreset = useMemo(() => ({ start: '2027-02-05', end: '2027-02-09' }), []);

  useEffect(() => { setIsMounted(true); }, []);

  const dedupedInitial = useMemo(() => dedupeEvents(initialEvents), [initialEvents]);

  const EXHIBITION_VIBE = ['靜態展覽'];
  const EXHIBITION_TITLE = /個展|聯展|特展/;
  const PERFORMANCE_TAGS = ['音樂演出', '舞蹈', '戲劇表演', '官方展演', '電影放映'];
  const LECTURE_TAGS = ['講座工作坊'];
  const WORKSHOP_TAGS = ['講座工作坊', '工作坊'];

  const matchCategory = (event: Event, target: '演出' | '講座' | '展覽' | '工作坊'): boolean => {
    if (event.category === target) return true;
    if (target === '展覽') return EXHIBITION_VIBE.some(t => event.vibe_tags?.includes(t)) || EXHIBITION_TITLE.test(event.title);
    if (target === '演出') return event.vibe_tags?.some(t => PERFORMANCE_TAGS.some(pt => t.includes(pt))) ?? false;
    if (target === '講座') return event.vibe_tags?.some(t => LECTURE_TAGS.some(lt => t.includes(lt))) ?? false;
    if (target === '工作坊') return event.vibe_tags?.some(t => WORKSHOP_TAGS.some(wt => t.includes(wt))) ?? false;
    return false;
  };

  const DISTRICT_KEYWORDS = {
    city:     ['台東市', '臺東市', '市區', '設計中心', '鐵花', '美術館', '藝文中心', '美學館', '波浪屋', '史前', '更生路', '正氣路', '中山路', '中華路'],
    sea:      ['東河', '成功', '長濱', '三仙台', '都蘭', '加路蘭', '金樽', '比西里岸', '杉原', '富岡', '海岸', '海線', '小馬', '石雨傘', '泰源', '宜灣', '靜浦', '磯崎'],
    mountain: ['鹿野', '關山', '池上', '延平', '海端', '初鹿', '伯朗大道', '高台', '縱谷', '山線', '瑞源', '瑞穗', '六十石山', '電光', '永安'],
    south:    ['太麻里', '金峰', '大武', '達仁', '多良', '知本', '南迴', '大鳥', '金崙', '大溪', '富山'],
    island:   ['綠島', '蘭嶼'],
    other:    [] as string[],
  } as const;

  const REGION_DB_MAP: Record<string, keyof typeof DISTRICT_KEYWORDS> = {
    '市區': 'city', '台東市': 'city', '臺東市': 'city',
    '海線': 'sea',
    '山線': 'mountain',
    '南迴': 'south', '南迴線': 'south',
    '離島': 'island',
  };

  const getEventDistrict = (event: Event): keyof typeof DISTRICT_KEYWORDS => {
    if (event.region) {
      const mapped = REGION_DB_MAP[event.region];
      if (mapped) return mapped;
    }
    const searchText = `${event.address ?? ''} ${event.venue_name} ${event.title}`.replace(/臺/g, '台');
    if (DISTRICT_KEYWORDS.island.some(kw => searchText.includes(kw))) return 'island';
    if (DISTRICT_KEYWORDS.city.some(kw => searchText.includes(kw))) return 'city';
    if (DISTRICT_KEYWORDS.south.some(kw => searchText.includes(kw))) return 'south';
    if (DISTRICT_KEYWORDS.mountain.some(kw => searchText.includes(kw))) return 'mountain';
    if (DISTRICT_KEYWORDS.sea.some(kw => searchText.includes(kw))) return 'sea';
    return 'other';
  };

  const isFiltering = Boolean(startDate && endDate);

  let currentEvents = dedupedInitial;
  let missedEvents: Event[] = [];

  if (isFiltering) {
    currentEvents = dedupedInitial.filter(event => {
      const status = getEventDateStatus(event, TODAY, startDate, endDate);
      return status.isWithinTrip;
    });

    const sevenDaysAfterStr = addDaysStr(endDate, 7);
    missedEvents = dedupedInitial.filter(event => {
      const status = getEventDateStatus(event, TODAY, startDate, endDate);
      return !status.isInvalid && status.startDate > endDate && status.startDate <= sevenDaysAfterStr;
    });
  }

  if (viewMode !== 'all') {
    currentEvents = currentEvents.filter(e => matchCategory(e, viewMode));
  }
  if (districtFilter !== 'all') {
    currentEvents = currentEvents.filter(e => getEventDistrict(e) === districtFilter);
  }

  currentEvents = [...currentEvents].sort((a, b) => {
    const aIsPerf = a.category === '演出' || (a.vibe_tags?.some(t => PERFORMANCE_TAGS.some(pt => t.includes(pt))) ?? false);
    const bIsPerf = b.category === '演出' || (b.vibe_tags?.some(t => PERFORMANCE_TAGS.some(pt => t.includes(pt))) ?? false);
    if (aIsPerf && !bIsPerf) return -1;
    if (!aIsPerf && bIsPerf) return 1;
    const aEnd = a.end_time ? new Date(a.end_time).getTime() : Infinity;
    const bEnd = b.end_time ? new Date(b.end_time).getTime() : Infinity;
    return aEnd - bEnd;
  });

  const hasLoadedPoster = useCallback(
    (ev: Event): boolean => {
      const raw = ev.image_captured || ev.engagement_metrics?.image_captured;
      return isValidPosterUrl(raw) && !brokenImageIds[ev.id];
    },
    [brokenImageIds],
  );

  // 本期編輯焦點：優先選「有真實載入圖片且日期合理」的第一筆
  const featuredEvent = useMemo(() => {
    if (currentEvents.length === 0) return null;
    return (
      currentEvents.find(ev => {
        const ds = getEventDateStatus(ev, TODAY, startDate, endDate);
        return hasLoadedPoster(ev) && !ds.isWarning;
      }) ??
      currentEvents.find(hasLoadedPoster) ??
      currentEvents[0]
    );
  }, [currentEvents, TODAY, startDate, endDate, hasLoadedPoster]);

  // 分區呈現（且排除已作為「本期編輯焦點」的那筆）：
  // 1) 有真實且載入成功圖片 → 「當期活動目錄」2欄雜誌圖文卡
  // 2) 無圖或破圖 → 「更多藝文檔期（文字索引）」瑞士刊物列表
  const remainingEvents = useMemo(
    () => (featuredEvent ? currentEvents.filter(ev => ev.id !== featuredEvent.id) : currentEvents),
    [currentEvents, featuredEvent],
  );
  const photoCatalogEvents = useMemo(
    () => remainingEvents.filter(hasLoadedPoster),
    [remainingEvents, hasLoadedPoster],
  );
  const textIndexEvents = useMemo(
    () => remainingEvents.filter(ev => !hasLoadedPoster(ev)),
    [remainingEvents, hasLoadedPoster],
  );

  const handleStayLonger = (e: React.MouseEvent, event: Event) => {
    e.preventDefault();
    addTripDay();
    addEvent(event, { isExtraDayTrigger: true });
  };

  const handleQuickAdd = (e: React.MouseEvent, event: Event) => {
    e.preventDefault();
    e.stopPropagation();
    const isAdded = plannedEvents.some(p => p.id === event.id);
    if (isAdded) {
      removeEvent(event.id);
      toast('已從我的路線移除', { description: event.title });
      return;
    }

    if (!startDate) {
      toast('請先設定在臺東的日期', {
        description: '選擇日期區間後，即可將活動排入您的專屬路線。',
      });
      document.getElementById('tour-date-filter')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const mismatchDate = getDateMismatch(event, startDate, endDate);
    if (mismatchDate) {
      const newStart = mismatchDate < startDate ? mismatchDate : startDate;
      const newEnd = mismatchDate > endDate ? mismatchDate : endDate;
      setTripDates(newStart, newEnd);
      addEvent(event);
      setPendingJumpToDate(mismatchDate);
      const dateLabel = formatDateZH(mismatchDate);
      toast('已自動延長您的行程日期', {
        description: `已排入 ${dateLabel}。`,
        action: {
          label: '查看住宿',
          onClick: () => window.open(buildAgodaUrl(newStart, addOneDay(newEnd)), '_blank'),
        },
        duration: 6000,
      });
      return;
    }

    addEvent(event);
    toast('已加入我的路線', { description: event.title });
  };

  if (!isMounted) return null;

  const activePreset =
    !startDate && !endDate ? 'all'
    : startDate === TODAY && endDate === TODAY ? 'today'
    : startDate === weekend.start && endDate === weekend.end ? 'weekend'
    : startDate === newYearPreset.start && endDate === newYearPreset.end ? 'newyear'
    : startDate === lunarNewYearPreset.start && endDate === lunarNewYearPreset.end ? 'lny'
    : 'custom';

  const featuredStatus = featuredEvent
    ? getEventDateStatus(featuredEvent, TODAY, startDate, endDate)
    : null;

  return (
    <>
      {/* ── 一、緊湊版「我在臺東的日期」與篩選列（確保手機第一屏可見焦點海報） ── */}
      <section id="tour-date-filter" className="mb-5 pb-3 border-b border-[rgba(30,29,26,0.10)] space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-serif font-semibold text-sm sm:text-base text-[#1E1D1A] shrink-0">
              我在臺東的日期
            </h2>
            {isFiltering && (
              <span className="font-editorial-mono text-xs text-[#B85035]">
                {formatDateMono(startDate)} – {formatDateMono(endDate)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[280px]">
            <div className="flex-1 min-w-0">
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                onSelect={(start, end) => setTripDates(start, end)}
              />
            </div>
            {isFiltering && (
              <button
                type="button"
                onClick={() => setTripDates('', '')}
                className="shrink-0 min-h-[44px] px-3 text-xs font-medium text-[#6E6A63] hover:text-[#1E1D1A] border border-[rgba(30,29,26,0.18)] rounded-[2px] transition-colors"
              >
                清除
              </button>
            )}
          </div>
        </div>

        {/* 快速日期文字選單 */}
        <div className="flex items-center gap-4 border-b border-[rgba(30,29,26,0.10)] overflow-x-auto no-scrollbar">
          {(
            [
              { key: 'all',     label: '全部檔期', onClick: () => setTripDates('', '') },
              { key: 'today',   label: '今天',     onClick: () => setTripDates(TODAY, TODAY) },
              { key: 'weekend', label: '本週末',   onClick: () => setTripDates(weekend.start, weekend.end) },
              { key: 'newyear', label: '跨年',     onClick: () => setTripDates(newYearPreset.start, newYearPreset.end) },
              { key: 'lny',     label: '春節',     onClick: () => setTripDates(lunarNewYearPreset.start, lunarNewYearPreset.end) },
            ] as const
          ).map(({ key, label, onClick }) => {
            const active = activePreset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={onClick}
                className={[
                  'shrink-0 min-h-[44px] px-1 text-sm whitespace-nowrap transition-colors border-b-2 -mb-[1px]',
                  active
                    ? 'border-[#B85035] text-[#B85035] font-medium'
                    : 'border-transparent text-[#6E6A63] hover:text-[#1E1D1A]',
                ].join(' ')}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* 地區與類型文字篩選（緊湊單列／雙列水平滑動） */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-editorial-mono text-[10px] tracking-[0.18em] text-[#6E6A63] uppercase shrink-0">
              地區
            </span>
            <div className="flex-1 min-w-0 flex items-center gap-3.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { key: 'all',      label: '全部' },
                  { key: 'city',     label: '市區' },
                  { key: 'sea',      label: '海線' },
                  { key: 'mountain', label: '山線' },
                  { key: 'south',    label: '南迴線' },
                  { key: 'island',   label: '離島' },
                ] as const
              ).map(({ key, label }) => {
                const active = districtFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDistrictFilter(key)}
                    className={[
                      'shrink-0 min-h-[44px] px-0.5 text-sm whitespace-nowrap transition-colors border-b-2',
                      active
                        ? 'border-[#B85035] text-[#B85035] font-medium'
                        : 'border-transparent text-[#6E6A63] hover:text-[#1E1D1A]',
                    ].join(' ')}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden sm:block w-px h-4 bg-[rgba(30,29,26,0.10)] shrink-0" />

          <div id="tour-event-type-filter" className="flex items-center gap-3 min-w-0">
            <span className="font-editorial-mono text-[10px] tracking-[0.18em] text-[#6E6A63] uppercase shrink-0">
              類型
            </span>
            <div className="flex-1 min-w-0 flex items-center gap-3.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { key: 'all',  label: '全部' },
                  { key: '演出', label: '演出' },
                  { key: '講座', label: '講座' },
                  { key: '展覽', label: '展覽' },
                  { key: '工作坊', label: '工作坊' },
                ] as const
              ).map(({ key, label }) => {
                const active = viewMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setViewMode(key)}
                    className={[
                      'shrink-0 min-h-[44px] px-0.5 text-sm whitespace-nowrap transition-colors border-b-2',
                      active
                        ? 'border-[#B85035] text-[#B85035] font-medium'
                        : 'border-transparent text-[#6E6A63] hover:text-[#1E1D1A]',
                    ].join(' ')}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── 二、本期編輯焦點（不與下方目錄重複，圖片滿版貼齊） ── */}
      {featuredEvent && featuredStatus && (
        <section className="mb-10 bg-[#F2EFE9] border border-[rgba(30,29,26,0.10)] rounded-[2px] overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div
              onClick={() => setSelectedEvent(featuredEvent)}
              className="md:col-span-5 relative aspect-[16/10] w-full bg-[#EAE5DC] overflow-hidden cursor-pointer border-b md:border-b-0 md:border-r border-[rgba(30,29,26,0.10)]"
            >
              <EventPoster
                event={featuredEvent}
                startDate={featuredStatus.startDate}
                endDate={featuredStatus.endDate}
                isInvalidDate={featuredStatus.isInvalid}
                fit="cover"
                onImageError={handleImageError}
              />
            </div>

            <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-center gap-2.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-editorial-mono text-[11px] tracking-[0.2em] text-[#B85035] uppercase font-medium">
                  本期編輯焦點
                </span>
                {featuredStatus.label && (
                  <span
                    className={
                      featuredStatus.isWarning
                        ? 'text-xs px-2 py-0.5 border border-[rgba(30,29,26,0.20)] text-[#6E6A63] rounded-[2px]'
                        : 'text-xs px-2 py-0.5 bg-[#B85035] text-[#FAF8F4] rounded-[2px]'
                    }
                  >
                    {featuredStatus.label}
                  </span>
                )}
              </div>

              <h2 className="font-serif font-bold text-xl sm:text-2xl md:text-3xl text-[#1E1D1A] leading-snug">
                {featuredEvent.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#6E6A63]">
                <span className="font-editorial-mono">
                  {featuredStatus.isInvalid
                    ? '日期待確認'
                    : featuredStatus.endDate && featuredStatus.endDate !== featuredStatus.startDate
                      ? `${formatDateMono(featuredStatus.startDate)} – ${formatDateMono(featuredStatus.endDate)}`
                      : formatDateMono(featuredStatus.startDate)}
                </span>
                {featuredEvent.region && <span>{featuredEvent.region}</span>}
                <span className="inline-flex items-center gap-1">
                  <MapPin size={14} />
                  {featuredEvent.venue_name}
                </span>
              </div>

              <p className="text-[15px] text-[#6E6A63] leading-relaxed line-clamp-2">
                {featuredEvent.description || featuredEvent.long_description || '臺東此時此地的重點藝文展演。'}
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(featuredEvent)}
                  className="min-h-[44px] px-5 bg-[#B85035] hover:bg-[#9e422b] text-[#FAF8F4] text-sm font-medium rounded-[2px] transition-colors inline-flex items-center gap-1.5"
                >
                  <span>閱讀詳情</span>
                  <ArrowUpRight size={15} />
                </button>
                <div className="min-w-[150px]">
                  <AddItineraryButton event={featuredEvent} />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 三、當期活動目錄（僅呈現有真實圖片之活動，2欄雜誌圖文卡） ── */}
      <section className="w-full">
        {currentEvents.length === 0 ? (
          <div className="py-16 text-center border border-[rgba(30,29,26,0.10)] bg-[#F2EFE9] rounded-[2px] flex flex-col items-center px-6">
            <CalendarX className="text-[#6E6A63] mb-3" size={32} />
            <p className="font-serif text-lg text-[#1E1D1A] mb-1">這段期間暫無符合的活動</p>
            <p className="text-[15px] text-[#6E6A63]">試著放寬日期區間、地區或活動類型。</p>
          </div>
        ) : (
          <>
            {photoCatalogEvents.length > 0 && (
              <div className="mb-12">
                <div className="mb-5 pb-3 border-b border-[rgba(30,29,26,0.10)] flex items-baseline justify-between">
                  <h2 className="font-serif font-bold text-xl sm:text-2xl text-[#1E1D1A]">
                    {isFiltering ? '停留期間活動目錄' : '當期活動目錄'}
                  </h2>
                  <span className="font-editorial-mono text-xs text-[#6E6A63]">
                    {photoCatalogEvents.length} ITEMS
                  </span>
                </div>

                <div id="tour-event-grid" className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full min-w-0">
                  {photoCatalogEvents.map((event) => {
                    const isAdded = plannedEvents.some(p => p.id === event.id);
                    return (
                      <EventCard
                        key={event.id}
                        event={event}
                        todayStr={TODAY}
                        tripStart={startDate}
                        tripEnd={endDate}
                        isAdded={isAdded}
                        onQuickAdd={handleQuickAdd}
                        onOpenDetail={setSelectedEvent}
                        onImageError={handleImageError}
                        onMouseEnter={() => setHoveredEventId(event.id)}
                        onMouseLeave={() => setHoveredEventId(null)}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── 四、更多藝文檔期（文字索引：無圖／破圖活動採瑞士刊物列表） ── */}
            {textIndexEvents.length > 0 && (
              <div className="mb-12">
                <div className="mb-4 pb-3 border-b border-[rgba(30,29,26,0.10)] flex items-baseline justify-between">
                  <div>
                    <p className="font-editorial-mono text-[11px] tracking-[0.18em] text-[#6E6A63] uppercase mb-1">
                      PROGRAM INDEX
                    </p>
                    <h2 className="font-serif font-bold text-xl text-[#1E1D1A]">
                      更多藝文檔期（文字索引）
                    </h2>
                  </div>
                  <span className="font-editorial-mono text-xs text-[#6E6A63]">
                    {textIndexEvents.length} ENTRIES
                  </span>
                </div>

                <ul className="divide-y divide-[rgba(30,29,26,0.10)] border-b border-[rgba(30,29,26,0.10)]">
                  {textIndexEvents.map((event) => {
                    const ds = getEventDateStatus(event, TODAY, startDate, endDate);
                    const dateText = ds.isInvalid
                      ? '日期待確認'
                      : ds.endDate && ds.endDate !== ds.startDate
                        ? `${formatDateMono(ds.startDate)} – ${formatDateMono(ds.endDate)}`
                        : formatDateMono(ds.startDate);
                    const isAdded = plannedEvents.some(p => p.id === event.id);

                    return (
                      <li
                        key={event.id}
                        onClick={() => setSelectedEvent(event)}
                        onMouseEnter={() => setHoveredEventId(event.id)}
                        onMouseLeave={() => setHoveredEventId(null)}
                        className="py-4 px-1 hover:bg-[#F2EFE9]/70 transition-colors cursor-pointer"
                      >
                        {/* 桌機水平對齊 / 手機精簡兩行 */}
                        <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                          {/* 日期 + 狀態（手機第一行） */}
                          <div className="flex items-center justify-between md:justify-start gap-3 md:w-52 shrink-0">
                            <span className="font-editorial-mono text-[13px] text-[#6E6A63]">
                              {dateText}
                            </span>
                            {ds.label && (
                              <span
                                className={
                                  ds.isWarning
                                    ? 'md:hidden text-[11px] px-2 py-0.5 border border-[rgba(30,29,26,0.18)] text-[#6E6A63] rounded-[2px]'
                                    : 'md:hidden text-[11px] font-medium px-2 py-0.5 bg-[#B85035] text-[#FAF8F4] rounded-[2px]'
                                }
                              >
                                {ds.label}
                              </span>
                            )}
                          </div>

                          {/* 標題 */}
                          <div className="flex-1 min-w-0">
                            <h3 className="font-serif font-bold text-[17px] text-[#1E1D1A] leading-snug line-clamp-2 md:truncate">
                              {event.title}
                            </h3>
                            <p className="md:hidden text-xs text-[#6E6A63] mt-0.5 truncate">
                              {event.region ? `${event.region} · ` : ''}{event.venue_name}
                            </p>
                          </div>

                          {/* 地區與場地（桌機） */}
                          <div className="hidden md:flex items-center gap-1.5 w-48 shrink-0 text-sm text-[#6E6A63] truncate">
                            <span className="truncate">
                              {event.region ? `${event.region}｜` : ''}{event.venue_name}
                            </span>
                          </div>

                          {/* 狀態標記（桌機） */}
                          <div className="hidden md:flex w-36 shrink-0 justify-end">
                            {ds.label && (
                              <span
                                className={
                                  ds.isWarning
                                    ? 'text-xs px-2 py-0.5 border border-[rgba(30,29,26,0.18)] text-[#6E6A63] rounded-[2px] truncate'
                                    : 'text-xs font-medium px-2 py-0.5 bg-[#B85035] text-[#FAF8F4] rounded-[2px]'
                                }
                              >
                                {ds.label}
                              </span>
                            )}
                          </div>

                          {/* 操作按鈕 */}
                          <div className="flex items-center justify-end gap-2 shrink-0 pt-1 md:pt-0">
                            <button
                              type="button"
                              onClick={(e) => handleQuickAdd(e, event)}
                              className={[
                                'min-h-[44px] px-3 text-xs font-medium rounded-[2px] border transition-colors inline-flex items-center gap-1',
                                isAdded
                                  ? 'bg-[#B85035] border-[#B85035] text-[#FAF8F4]'
                                  : 'bg-[#FAF8F4] border-[rgba(30,29,26,0.20)] text-[#1E1D1A] hover:border-[#B85035] hover:text-[#B85035]',
                              ].join(' ')}
                            >
                              {isAdded ? <Check size={14} /> : <Plus size={14} />}
                              <span>{isAdded ? '已加入' : '加入路線'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEvent(event);
                              }}
                              className="min-h-[44px] px-2 text-xs font-medium text-[#1E1D1A] hover:text-[#B85035] inline-flex items-center gap-1"
                            >
                              <span>詳情</span>
                              <ArrowUpRight size={14} />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}

        {isFiltering && missedEvents.length > 0 && (
          <div className="mt-14 pt-8 border-t border-[rgba(30,29,26,0.10)]">
            <div className="mb-6">
              <p className="font-editorial-mono text-[11px] tracking-[0.18em] text-[#B85035] uppercase mb-1">
                EXTEND YOUR STAY
              </p>
              <h3 className="font-serif font-bold text-xl text-[#1E1D1A] mb-1">
                若多留幾天，還可以遇見
              </h3>
              <p className="text-[15px] text-[#6E6A63]">
                離開後 7 日內即將登場的臺東藝文活動。
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full min-w-0">
              {missedEvents.map((event) => (
                <div key={event.id} className="flex flex-col gap-2">
                  <EventCard
                    event={event}
                    todayStr={TODAY}
                    tripStart={startDate}
                    tripEnd={endDate}
                    onOpenDetail={setSelectedEvent}
                    onImageError={handleImageError}
                    onMouseEnter={() => setHoveredEventId(event.id)}
                    onMouseLeave={() => setHoveredEventId(null)}
                  />
                  <button
                    type="button"
                    onClick={(e) => handleStayLonger(e, event)}
                    className="min-h-[44px] w-full border border-[rgba(30,29,26,0.20)] hover:border-[#B85035] text-[#1E1D1A] hover:text-[#B85035] text-sm font-medium rounded-[2px] transition-colors"
                  >
                    多留一天並排入此活動
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ── 五、場域分布（獨立寬版地圖區塊，低彩度暖紙濾鏡） ── */}
      <section className="mt-14 pt-8 border-t border-[rgba(30,29,26,0.10)] w-full">
        <div className="mb-4 flex items-baseline justify-between">
          <div>
            <p className="font-editorial-mono text-[11px] tracking-[0.18em] text-[#6E6A63] uppercase mb-1">
              FIELD MAP
            </p>
            <h2 className="font-serif font-bold text-xl text-[#1E1D1A]">
              場域分布
            </h2>
          </div>
          <span className="font-editorial-mono text-xs text-[#6E6A63]">
            {currentEvents.length} LOCATIONS
          </span>
        </div>
        <div
          className="relative w-full max-w-full min-w-0 h-[320px] sm:h-[400px] md:h-[440px] overflow-hidden border border-[rgba(30,29,26,0.10)] rounded-[2px] bg-[#F2EFE9]"
          style={{ filter: 'saturate(0.65) sepia(0.12)' }}
        >
          <EventsMapDynamic events={currentEvents} />
        </div>
      </section>

      <EventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </>
  );
}
