'use client';

import React, { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  EDITORIAL_TOKENS,
  EventPoster,
  EditorialEventItem,
  StatusDot,
} from '@/components/EventCard';
import DateRangePicker from '@/components/DateRangePicker';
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
import { CURATED_FEATURE_OVERRIDE } from '@/lib/curatedFeature';

const EventsMapDynamic = dynamic(() => import('@/components/EventsMap'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '100%', background: EDITORIAL_TOKENS.posterBg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: EDITORIAL_TOKENS.sub, fontSize: 14 }}>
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

/** 純文字底線篩選項目 */
const textLinkStyle = (active: boolean): React.CSSProperties => ({
  fontSize: 15,
  color: active ? EDITORIAL_TOKENS.accent : EDITORIAL_TOKENS.ink,
  paddingBottom: 4,
  borderBottom: active ? `1px solid ${EDITORIAL_TOKENS.accent}` : '1px solid transparent',
  fontWeight: active ? 600 : 400,
  minHeight: 44,
  display: 'inline-flex',
  alignItems: 'center',
  whiteSpace: 'nowrap',
  flexShrink: 0,
});

function getShortTitle(title: string): string {
  const cleaned = title.replace(/【[^】]*】/g, '').trim();
  const base = cleaned || title;
  return base.length > 14 ? `${base.slice(0, 14)}` : base;
}

function getEventKind(event: Event): string {
  if (event.category) return event.category;
  if (event.vibe_tags?.some(t => t.includes('展覽'))) return '展覽';
  if (event.vibe_tags?.some(t => t.includes('講座'))) return '講座';
  if (event.vibe_tags?.some(t => t.includes('工作坊'))) return '工作坊';
  return '藝文活動';
}

export default function EventBrowser({
  initialEvents,
  archivedEvents = [],
}: {
  initialEvents: Event[];
  archivedEvents?: Event[];
}) {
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
  const [openEventId, setOpenEventId] = useState<string | null>(null);
  const [showArchive, setShowArchive] = useState(false);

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

  // 本期策展焦點：支援手動置頂（customFeature 或 pinnedEventId），未指定時維持預設
  const customFeature = !showArchive ? CURATED_FEATURE_OVERRIDE?.customFeature ?? null : null;
  const pinnedEvent = useMemo(() => {
    const pinnedId = CURATED_FEATURE_OVERRIDE?.pinnedEventId;
    if (!pinnedId || customFeature || showArchive) return null;
    return dedupedInitial.find(ev => ev.id === pinnedId) ?? null;
  }, [dedupedInitial, customFeature, showArchive]);

  const featuredEvent = useMemo(() => {
    if (showArchive || customFeature) return null;
    if (pinnedEvent) return pinnedEvent;
    if (currentEvents.length === 0) return null;
    return (
      currentEvents.find(ev => {
        const raw = ev.image_captured || ev.engagement_metrics?.image_captured;
        const ds = getEventDateStatus(ev, TODAY, startDate, endDate);
        return isValidPosterUrl(raw) && !ds.isWarning;
      }) ?? currentEvents[0]
    );
  }, [showArchive, customFeature, pinnedEvent, currentEvents, TODAY, startDate, endDate]);

  const catalogEvents = useMemo(
    () => (featuredEvent ? currentEvents.filter(ev => ev.id !== featuredEvent.id) : currentEvents),
    [currentEvents, featuredEvent],
  );

  const filteredArchivedEvents = useMemo(() => {
    let list = dedupeEvents(archivedEvents);
    if (viewMode !== 'all') {
      list = list.filter(e => matchCategory(e, viewMode));
    }
    if (districtFilter !== 'all') {
      list = list.filter(e => getEventDistrict(e) === districtFilter);
    }
    return list;
  }, [archivedEvents, viewMode, districtFilter]);

  const handleToggleSave = (event: Event) => {
    const isAdded = plannedEvents.some(p => p.id === event.id);
    if (isAdded) {
      removeEvent(event.id);
      toast('已從我的路線移除', { description: event.title });
      return;
    }

    if (!startDate) {
      toast('請先設定在臺東的日期', {
        description: '選擇日期區間後，即可將活動排入您的路線。',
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

  const handleStayLonger = (event: Event) => {
    addTripDay();
    addEvent(event, { isExtraDayTrigger: true });
  };

  const renderDetailNode = (event: Event) => (
    <>
      <div>
        <p style={{ fontSize: 15, lineHeight: 1.85, color: EDITORIAL_TOKENS.ink, margin: 0, whiteSpace: 'pre-wrap' }}>
          {event.long_description || event.description || '目前暫無詳細介紹。'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: EDITORIAL_TOKENS.sub }}>
        <div>
          <span className="font-editorial-mono" style={{ fontSize: 11, letterSpacing: '0.14em', display: 'block', marginBottom: 4 }}>
            VENUE
          </span>
          <span style={{ color: EDITORIAL_TOKENS.ink }}>{event.venue_name}</span>
        </div>
        {event.source_url && (
          <a
            href={event.source_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: EDITORIAL_TOKENS.ink,
              borderBottom: `1px solid ${EDITORIAL_TOKENS.hair}`,
              paddingBottom: 2,
              width: 'fit-content',
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            官方來源 →
          </a>
        )}
        {event.ticket_url?.startsWith('http') && (
          <a
            href={event.ticket_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: EDITORIAL_TOKENS.accent,
              borderBottom: `1px solid ${EDITORIAL_TOKENS.accent}`,
              paddingBottom: 2,
              width: 'fit-content',
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            票務資訊 →
          </a>
        )}
        <Link
          href={`/event/${event.id}`}
          style={{
            color: EDITORIAL_TOKENS.sub,
            borderBottom: `1px solid ${EDITORIAL_TOKENS.hair}`,
            paddingBottom: 2,
            width: 'fit-content',
            minHeight: 44,
            display: 'inline-flex',
            alignItems: 'center',
          }}
        >
          獨立頁閱讀 →
        </Link>
      </div>
    </>
  );

  if (!isMounted) return null;

  const activePreset =
    !startDate && !endDate ? 'all'
    : startDate === TODAY && endDate === TODAY ? 'today'
    : startDate === weekend.start && endDate === weekend.end ? 'weekend'
    : startDate === newYearPreset.start && endDate === newYearPreset.end ? 'newyear'
    : startDate === lunarNewYearPreset.start && endDate === lunarNewYearPreset.end ? 'lny'
    : 'custom';

  const getEventDisplayProps = (ev: Event) => {
    const ds = getEventDateStatus(ev, TODAY, startDate, endDate);
    const rawImg = ev.image_captured || ev.engagement_metrics?.image_captured;
    const validImg = isValidPosterUrl(rawImg) && rawImg ? encodeURI(rawImg) : null;
    const dates = ds.isInvalid
      ? '站上寫 日期待確認'
      : ds.endDate && ds.endDate !== ds.startDate
        ? `${formatDateMono(ds.startDate)} – ${formatDateMono(ds.endDate)}`
        : formatDateMono(ds.startDate);
    const inStay = Boolean(!ds.isWarning && (isFiltering ? ds.isWithinTrip : ds.isOngoingToday));
    const statusLabel = ds.label ?? (isFiltering ? '期間外' : '即將登場');

    return {
      id: ev.id,
      title: ev.title,
      shortTitle: getShortTitle(ev.title),
      region: ev.region || '臺東',
      kind: getEventKind(ev),
      dates,
      line: ev.description || ev.long_description || ev.venue_name,
      imageUrl: validImg,
      inStay,
      statusLabel,
    };
  };

  return (
    <>
      {/* ── 一、我在臺東的日期與純文字底線篩選列 ── */}
      <section
        id="tour-date-filter"
        style={{
          paddingBottom: 24,
          borderBottom: `1px solid ${EDITORIAL_TOKENS.hair}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <span style={{ fontSize: 13, color: EDITORIAL_TOKENS.sub, letterSpacing: '0.1em' }}>
              我在臺東的日期
            </span>
            {isFiltering && (
              <span style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 13, color: EDITORIAL_TOKENS.accent }}>
                {formatDateMono(startDate)} – {formatDateMono(endDate)}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', maxWidth: 320 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                onSelect={(start, end) => setTripDates(start, end)}
              />
            </div>
            {isFiltering && (
              <button
                type="button"
                className="cr-btn"
                onClick={() => setTripDates('', '')}
                style={{
                  fontSize: 13,
                  color: EDITORIAL_TOKENS.sub,
                  borderBottom: `1px solid ${EDITORIAL_TOKENS.hair}`,
                  minHeight: 44,
                  flexShrink: 0,
                }}
              >
                清除
              </button>
            )}
          </div>
        </div>

        {/* 日期預設純文字選單 */}
        <div className="no-scrollbar" style={{ display: 'flex', gap: 22, overflowX: 'auto' }}>
          {(
            [
              { key: 'all',     label: '全部檔期', onClick: () => setTripDates('', '') },
              { key: 'today',   label: '今天',     onClick: () => setTripDates(TODAY, TODAY) },
              { key: 'weekend', label: '本週末',   onClick: () => setTripDates(weekend.start, weekend.end) },
              { key: 'newyear', label: '跨年',     onClick: () => setTripDates(newYearPreset.start, newYearPreset.end) },
              { key: 'lny',     label: '春節',     onClick: () => setTripDates(lunarNewYearPreset.start, lunarNewYearPreset.end) },
            ] as const
          ).map(({ key, label, onClick }) => (
            <button
              key={key}
              type="button"
              className="cr-btn"
              onClick={onClick}
              style={textLinkStyle(activePreset === key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 地區與類型純文字選單 */}
        <div className="no-scrollbar" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 28px', alignItems: 'center' }}>
          <div className="no-scrollbar" style={{ display: 'flex', gap: 18, overflowX: 'auto', alignItems: 'center', maxWidth: '100%' }}>
            <span className="font-editorial-mono" style={{ fontSize: 11, color: EDITORIAL_TOKENS.sub, letterSpacing: '0.16em', flexShrink: 0 }}>
              地區
            </span>
            {(
              [
                { key: 'all',      label: '全部' },
                { key: 'city',     label: '市區' },
                { key: 'sea',      label: '海線' },
                { key: 'mountain', label: '山線' },
                { key: 'south',    label: '南迴線' },
                { key: 'island',   label: '離島' },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className="cr-btn"
                onClick={() => setDistrictFilter(key)}
                style={textLinkStyle(districtFilter === key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div id="tour-event-type-filter" className="no-scrollbar" style={{ display: 'flex', gap: 18, overflowX: 'auto', alignItems: 'center', maxWidth: '100%' }}>
            <span className="font-editorial-mono" style={{ fontSize: 11, color: EDITORIAL_TOKENS.sub, letterSpacing: '0.16em', flexShrink: 0 }}>
              類型
            </span>
            {(
              [
                { key: 'all',  label: '全部' },
                { key: '演出', label: '演出' },
                { key: '講座', label: '講座' },
                { key: '展覽', label: '展覽' },
                { key: '工作坊', label: '工作坊' },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className="cr-btn"
                onClick={() => setViewMode(key)}
                style={textLinkStyle(viewMode === key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── 二、本期策展焦點（.cr-feature，支援手動置頂或預設顯示） ── */}
      {customFeature && (
        <section className="cr-feature">
          <EventPoster
            no="01"
            shortTitle={customFeature.shortTitle || customFeature.title.slice(0, 14)}
            dates={customFeature.meta}
            imageUrl={customFeature.imageUrl ?? null}
            size="hero"
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: EDITORIAL_TOKENS.sub, letterSpacing: '0.14em' }}>
              <span style={{ color: EDITORIAL_TOKENS.accent, fontWeight: 600 }}>
                {customFeature.eyebrow || '本期策展焦點'}
              </span>
              {customFeature.statusLabel && (
                <>
                  <span>／</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: EDITORIAL_TOKENS.accent }}>
                    <StatusDot on />
                    {customFeature.statusLabel}
                  </span>
                </>
              )}
            </div>
            <h2
              style={{
                fontFamily: EDITORIAL_TOKENS.serif,
                fontSize: 32,
                lineHeight: 1.35,
                fontWeight: 600,
                margin: '14px 0 0',
                color: EDITORIAL_TOKENS.ink,
              }}
            >
              {customFeature.title}
            </h2>
            <div style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 13, color: EDITORIAL_TOKENS.sub, marginTop: 12 }}>
              {customFeature.meta}
            </div>
            <p style={{ fontSize: 15, lineHeight: 1.85, color: EDITORIAL_TOKENS.sub, margin: '14px 0 0' }}>
              {customFeature.summary}
            </p>
            {customFeature.href && (
              <div style={{ marginTop: 20, fontSize: 14 }}>
                <Link
                  href={customFeature.href}
                  style={{
                    color: EDITORIAL_TOKENS.ink,
                    borderBottom: `1px solid ${EDITORIAL_TOKENS.ink}`,
                    paddingBottom: 2,
                    minHeight: 44,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  {customFeature.linkLabel || '閱讀詳情 →'}
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {!customFeature && featuredEvent && (() => {
        const feat = getEventDisplayProps(featuredEvent);
        const isOpen = openEventId === featuredEvent.id;

        return (
          <section className="cr-feature">
            <button
              type="button"
              className="cr-btn"
              onClick={() => setOpenEventId(isOpen ? null : featuredEvent.id)}
              aria-label={feat.title}
            >
              <EventPoster
                no="01"
                shortTitle={feat.shortTitle}
                dates={feat.dates}
                imageUrl={feat.imageUrl}
                size="hero"
              />
            </button>

            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: EDITORIAL_TOKENS.sub, letterSpacing: '0.14em' }}>
                <span style={{ color: EDITORIAL_TOKENS.accent, fontWeight: 600 }}>本期策展焦點</span>
                <span>／</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: feat.inStay ? EDITORIAL_TOKENS.accent : EDITORIAL_TOKENS.sub }}>
                  <StatusDot on={feat.inStay} />
                  {feat.statusLabel}
                </span>
              </div>

              <h2
                style={{
                  fontFamily: EDITORIAL_TOKENS.serif,
                  fontSize: 32,
                  lineHeight: 1.35,
                  fontWeight: 600,
                  margin: '14px 0 0',
                  color: EDITORIAL_TOKENS.ink,
                }}
              >
                {feat.title}
              </h2>

              <div style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 13, color: EDITORIAL_TOKENS.sub, marginTop: 12 }}>
                {feat.dates}　·　{feat.region}　·　{featuredEvent.venue_name}
              </div>

              <p style={{ fontSize: 15, lineHeight: 1.85, color: EDITORIAL_TOKENS.sub, margin: '14px 0 0' }}>
                {feat.line}
              </p>

              <div style={{ display: 'flex', gap: 24, marginTop: 20, fontSize: 14 }}>
                <button
                  type="button"
                  className="cr-btn"
                  onClick={() => setOpenEventId(isOpen ? null : featuredEvent.id)}
                  style={{
                    color: EDITORIAL_TOKENS.ink,
                    borderBottom: `1px solid ${EDITORIAL_TOKENS.ink}`,
                    paddingBottom: 2,
                    minHeight: 44,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  {isOpen ? '收合' : '閱讀詳情'}
                </button>
                {/* 暫時隱藏焦點收藏按鈕（保留邏輯） */}
              </div>

              {isOpen && <div className="cr-detail-grid">{renderDetailNode(featuredEvent)}</div>}
            </div>
          </section>
        );
      })()}

      {/* ── 三、雙欄書頁式活動目錄（.cr-catalog） ── */}
      <section style={{ paddingTop: 40 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '8px 16px',
            marginBottom: 8,
          }}
        >
          <span style={{ fontSize: 12, letterSpacing: '0.18em', color: EDITORIAL_TOKENS.sub }}>
            {showArchive
              ? 'EVENT ARCHIVE'
              : isFiltering
                ? 'STAY CATALOG'
                : 'CURRENT CATALOG'}
          </span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
            {archivedEvents.length > 0 && (
              <button
                type="button"
                className="cr-btn"
                onClick={() => {
                  setOpenEventId(null);
                  setShowArchive(prev => !prev);
                }}
                style={{
                  fontSize: 13,
                  color: showArchive ? EDITORIAL_TOKENS.accent : EDITORIAL_TOKENS.sub,
                  borderBottom: `1px solid ${showArchive ? EDITORIAL_TOKENS.accent : EDITORIAL_TOKENS.hair}`,
                  paddingBottom: 2,
                  minHeight: 44,
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                {showArchive ? '← 返回當期活動' : `過往活動存檔（${archivedEvents.length}）`}
              </button>
            )}
            <span className="font-editorial-mono" style={{ fontSize: 12, color: EDITORIAL_TOKENS.sub }}>
              {showArchive ? filteredArchivedEvents.length : catalogEvents.length} ITEMS
            </span>
          </div>
        </div>

        {showArchive ? (
          filteredArchivedEvents.length === 0 ? (
            <div style={{ padding: '56px 0', borderTop: `1px solid ${EDITORIAL_TOKENS.hair}`, color: EDITORIAL_TOKENS.sub, fontSize: 15 }}>
              目前尚無符合篩選條件的過往活動存檔。
            </div>
          ) : (
            <div id="tour-event-grid" className="cr-catalog">
              {filteredArchivedEvents.map((ev, idx) => {
                const item = getEventDisplayProps(ev);
                const indexNo = `A${String(idx + 1).padStart(2, '0')}`;
                const isOpen = openEventId === ev.id;
                const isSaved = plannedEvents.some(p => p.id === ev.id);

                return (
                  <EditorialEventItem
                    key={ev.id}
                    event={item}
                    indexNo={indexNo}
                    inStay={false}
                    statusLabel="已結束 · 活動存檔"
                    isOpen={isOpen}
                    isSaved={isSaved}
                    onToggleOpen={() => setOpenEventId(isOpen ? null : ev.id)}
                    onToggleSave={() => handleToggleSave(ev)}
                    onMouseEnter={() => setHoveredEventId(ev.id)}
                    onMouseLeave={() => setHoveredEventId(null)}
                    detailNode={renderDetailNode(ev)}
                  />
                );
              })}
            </div>
          )
        ) : currentEvents.length === 0 ? (
          <div style={{ padding: '56px 0', borderTop: `1px solid ${EDITORIAL_TOKENS.hair}`, color: EDITORIAL_TOKENS.sub, fontSize: 15 }}>
            這段期間暫無符合條件的活動，請試著調整日期或篩選條件。
          </div>
        ) : (
          <div id="tour-event-grid" className="cr-catalog">
            {catalogEvents.map((ev, idx) => {
              const item = getEventDisplayProps(ev);
              const indexNo = String(idx + 2).padStart(2, '0');
              const isOpen = openEventId === ev.id;
              const isSaved = plannedEvents.some(p => p.id === ev.id);

              return (
                <EditorialEventItem
                  key={ev.id}
                  event={item}
                  indexNo={indexNo}
                  inStay={item.inStay}
                  statusLabel={item.statusLabel}
                  isOpen={isOpen}
                  isSaved={isSaved}
                  onToggleOpen={() => setOpenEventId(isOpen ? null : ev.id)}
                  onToggleSave={() => handleToggleSave(ev)}
                  onMouseEnter={() => setHoveredEventId(ev.id)}
                  onMouseLeave={() => setHoveredEventId(null)}
                  detailNode={renderDetailNode(ev)}
                />
              );
            })}
          </div>
        )}

        {/* 若多留幾天 */}
        {!showArchive && isFiltering && missedEvents.length > 0 && (
          <div style={{ marginTop: 48, paddingTop: 32, borderTop: `1px solid ${EDITORIAL_TOKENS.hair}` }}>
            <p className="font-editorial-mono" style={{ fontSize: 11, letterSpacing: '0.18em', color: EDITORIAL_TOKENS.accent, margin: '0 0 6px' }}>
              EXTEND YOUR STAY
            </p>
            <h3 style={{ fontFamily: EDITORIAL_TOKENS.serif, fontSize: 22, fontWeight: 600, margin: '0 0 20px' }}>
              若多留幾天，還可以遇見
            </h3>
            <div className="cr-catalog">
              {missedEvents.map((ev, idx) => {
                const item = getEventDisplayProps(ev);
                const indexNo = `E${idx + 1}`;
                const isOpen = openEventId === ev.id;
                const isSaved = plannedEvents.some(p => p.id === ev.id);
                return (
                  <EditorialEventItem
                    key={ev.id}
                    event={item}
                    indexNo={indexNo}
                    inStay={false}
                    statusLabel={item.statusLabel}
                    isOpen={isOpen}
                    isSaved={isSaved}
                    onToggleOpen={() => setOpenEventId(isOpen ? null : ev.id)}
                    onToggleSave={() => handleStayLonger(ev)}
                    detailNode={renderDetailNode(ev)}
                  />
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* ── 四、場域分布地圖（暫時隱藏不顯示，保留元件與座標邏輯） ── */}
      {/* <section style={{ marginTop: 56, paddingTop: 32, borderTop: `1px solid ${EDITORIAL_TOKENS.hair}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
          <span style={{ fontSize: 12, letterSpacing: '0.18em', color: EDITORIAL_TOKENS.sub }}>
            FIELD MAP
          </span>
          <span className="font-editorial-mono" style={{ fontSize: 12, color: EDITORIAL_TOKENS.sub }}>
            {currentEvents.length} LOCATIONS
          </span>
        </div>
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: 380,
            overflow: 'hidden',
            background: EDITORIAL_TOKENS.posterBg,
            filter: 'saturate(0.65) sepia(0.12)',
          }}
        >
          <EventsMapDynamic events={currentEvents} />
        </div>
      </section> */}
    </>
  );
}
