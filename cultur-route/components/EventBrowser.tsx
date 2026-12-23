'use client';

import React, { useState, useMemo, useTransition } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import {
  EDITORIAL_TOKENS,
  EditorialEventItem,
  StatusDot,
  useUsableImage,
} from '@/components/EventCard';
import { EditorialInterlude } from '@/components/SiteMasthead';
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
  displayRegion,
  displayKind,
  firstSentence,
} from '@/lib/eventUtils';
import { buildAgodaUrl, addOneDay } from '@/lib/agoda';
import { CURATED_FEATURE_OVERRIDE } from '@/lib/curatedFeature';

const EventsMapDynamic = dynamic(() => import('@/components/EventsMap'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '100%', background: EDITORIAL_TOKENS.surface, display: 'flex', alignItems: 'center', justifyContent: 'center', color: EDITORIAL_TOKENS.sub, fontSize: 14 }}>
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

/** 極簡線條頁籤樣式（太平洋深海青 #1E4D5C 選中底線） */
const tabLinkStyle = (active: boolean): React.CSSProperties => ({
  fontSize: 15,
  color: active ? EDITORIAL_TOKENS.teal : EDITORIAL_TOKENS.ink,
  paddingBottom: 4,
  borderBottom: active ? `2px solid ${EDITORIAL_TOKENS.teal}` : '2px solid transparent',
  fontWeight: active ? 600 : 400,
  minHeight: 44,
  display: 'inline-flex',
  alignItems: 'center',
  whiteSpace: 'nowrap',
  flexShrink: 0,
});

const EXHIBITION_VIBE = ['靜態展覽'];
const EXHIBITION_TITLE = /個展|聯展|特展/;
const PERFORMANCE_TAGS = ['音樂演出', '舞蹈', '戲劇表演', '官方展演', '電影放映'];
const LECTURE_TAGS = ['講座工作坊'];
const WORKSHOP_TAGS = ['講座工作坊', '工作坊'];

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

function matchCategory(event: Event, target: '演出' | '講座' | '展覽' | '工作坊'): boolean {
  if (event.category === target) return true;
  if (target === '展覽') return EXHIBITION_VIBE.some(t => event.vibe_tags?.includes(t)) || EXHIBITION_TITLE.test(event.title);
  if (target === '演出') return event.vibe_tags?.some(t => PERFORMANCE_TAGS.some(pt => t.includes(pt))) ?? false;
  if (target === '講座') return event.vibe_tags?.some(t => LECTURE_TAGS.some(lt => t.includes(lt))) ?? false;
  if (target === '工作坊') return event.vibe_tags?.some(t => WORKSHOP_TAGS.some(wt => t.includes(wt))) ?? false;
  return false;
}

function getEventDistrict(event: Event): keyof typeof DISTRICT_KEYWORDS {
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

  const [isPending, startTransition] = useTransition();
  const [viewMode, setViewMode] = useState<'all' | '演出' | '講座' | '展覽' | '工作坊'>('all');
  const [districtFilter, setDistrictFilter] = useState<'all' | 'city' | 'sea' | 'mountain' | 'south' | 'island'>('all');
  const [openEventId, setOpenEventId] = useState<string | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const TODAY = useMemo(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }), []);
  const weekend = useMemo(() => getNextWeekend(TODAY), [TODAY]);
  const newYearPreset = useMemo(() => {
    const year = Number(TODAY.slice(0, 4));
    return { start: `${year}-12-31`, end: `${year + 1}-01-01` };
  }, [TODAY]);
  const lunarNewYearPreset = useMemo(() => ({ start: '2027-02-05', end: '2027-02-09' }), []);

  const dedupedInitial = useMemo(() => dedupeEvents(initialEvents), [initialEvents]);
  const isFiltering = Boolean(startDate && endDate);

  const { currentEvents, missedEvents } = useMemo(() => {
    let list = dedupedInitial;
    let missed: Event[] = [];

    if (isFiltering) {
      list = dedupedInitial.filter(event => {
        const status = getEventDateStatus(event, TODAY, startDate, endDate);
        return status.isWithinTrip;
      });
      const sevenDaysAfterStr = addDaysStr(endDate, 7);
      missed = dedupedInitial.filter(event => {
        const status = getEventDateStatus(event, TODAY, startDate, endDate);
        return !status.isInvalid && status.startDate > endDate && status.startDate <= sevenDaysAfterStr;
      });
    }

    if (viewMode !== 'all') {
      list = list.filter(e => matchCategory(e, viewMode));
    }
    if (districtFilter !== 'all') {
      list = list.filter(e => getEventDistrict(e) === districtFilter);
    }

    list = [...list].sort((a, b) => {
      const aIsPerf = a.category === '演出' || (a.vibe_tags?.some(t => PERFORMANCE_TAGS.some(pt => t.includes(pt))) ?? false);
      const bIsPerf = b.category === '演出' || (b.vibe_tags?.some(t => PERFORMANCE_TAGS.some(pt => t.includes(pt))) ?? false);
      if (aIsPerf && !bIsPerf) return -1;
      if (!aIsPerf && bIsPerf) return 1;
      const aEnd = a.end_time ? new Date(a.end_time).getTime() : Infinity;
      const bEnd = b.end_time ? new Date(b.end_time).getTime() : Infinity;
      return aEnd - bEnd;
    });

    return { currentEvents: list, missedEvents: missed };
  }, [dedupedInitial, isFiltering, TODAY, startDate, endDate, viewMode, districtFilter]);

  // 本期封面精選（Visual Opener）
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

  // 右側「本週快速看點」3 則（排除封面主圖該則）
  const quickPicks = useMemo(() => {
    const pool = featuredEvent ? currentEvents.filter(ev => ev.id !== featuredEvent.id) : currentEvents;
    return pool.slice(0, 3);
  }, [currentEvents, featuredEvent]);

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

  const getEventDisplayProps = (ev: Event) => {
    const ds = getEventDateStatus(ev, TODAY, startDate, endDate);
    const rawImg = ev.image_captured || ev.engagement_metrics?.image_captured;
    const validImg = isValidPosterUrl(rawImg) && rawImg ? encodeURI(rawImg) : null;
    const dates = ds.isInvalid
      ? '日期待確認'
      : ds.endDate && ds.endDate !== ds.startDate
        ? `${formatDateMono(ds.startDate)} – ${formatDateMono(ds.endDate)}`
        : formatDateMono(ds.startDate);
    const highlight = Boolean(!ds.isWarning && (isFiltering ? ds.isWithinTrip : ds.isOngoingToday));
    const dimmed = Boolean(isFiltering && !ds.isWithinTrip);
    const statusLabel = ds.label ?? (isFiltering ? '期間外' : '即將登場');

    return {
      id: ev.id,
      title: ev.title,
      venue: ev.venue_name,
      region: displayRegion(ev.region),
      kind: displayKind(ev),
      dates,
      line: firstSentence(ev.description || ev.long_description || ''),
      imageUrl: validImg,
      highlight,
      dimmed,
      statusLabel,
    };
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
          <span style={{ fontSize: 12, color: EDITORIAL_TOKENS.sub, display: 'block', marginBottom: 4 }}>
            地點
          </span>
          <span style={{ color: EDITORIAL_TOKENS.ink }}>{event.venue_name}</span>
          {event.address && <span style={{ display: 'block', fontSize: 12, marginTop: 2 }}>{event.address}</span>}
        </div>
        {event.source_url && (
          <a
            href={event.source_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: EDITORIAL_TOKENS.teal,
              borderBottom: `1px solid ${EDITORIAL_TOKENS.teal}`,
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
              color: EDITORIAL_TOKENS.stamp,
              borderBottom: `1px solid ${EDITORIAL_TOKENS.stamp}`,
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
            color: EDITORIAL_TOKENS.ink,
            borderBottom: `1px solid ${EDITORIAL_TOKENS.gridline}`,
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

  const activePreset =
    !startDate && !endDate ? 'all'
    : startDate === TODAY && endDate === TODAY ? 'today'
    : startDate === weekend.start && endDate === weekend.end ? 'weekend'
    : startDate === newYearPreset.start && endDate === newYearPreset.end ? 'newyear'
    : startDate === lunarNewYearPreset.start && endDate === lunarNewYearPreset.end ? 'lny'
    : 'custom';

  const featuredProps = featuredEvent ? getEventDisplayProps(featuredEvent) : null;
  const openerImage = useUsableImage(customFeature ? customFeature.imageUrl : featuredProps?.imageUrl);

  return (
    <>
      {/* ── 一、首屏視覺開門（Visual Opener：左 60% 16:10 封面主圖 ＋ 右 40% 本週快速看點） ── */}
      {!showArchive && (customFeature || (featuredEvent && featuredProps)) && (
        <section className="cr-opener" aria-label="本期封面精選">
          <div>
            {openerImage.src ? (
              <Link
                href={customFeature?.href || `/event/${featuredEvent!.id}`}
                className="cr-opener-cover"
              >
                <span className="cr-opener-badge">
                  <StatusDot on={customFeature ? true : featuredProps!.highlight} />
                  <span>{customFeature?.eyebrow || '本期封面精選'}</span>
                  {!customFeature && featuredProps && (
                    <span style={{ opacity: 0.85 }}>· {featuredProps.statusLabel}</span>
                  )}
                </span>
                <Image
                  src={openerImage.src}
                  alt={customFeature?.title || featuredProps!.title}
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 620px"
                  quality={75}
                  onError={openerImage.onError}
                  style={{ objectFit: 'cover' }}
                />
              </Link>
            ) : (
              <div
                className="cr-opener-cover"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 24,
                }}
              >
                <span className="cr-opener-badge">
                  <StatusDot on={featuredProps?.highlight ?? true} />
                  <span>{customFeature?.eyebrow || '本期封面精選'}</span>
                </span>
                <p
                  style={{
                    fontFamily: EDITORIAL_TOKENS.serif,
                    fontSize: 'clamp(22px, 3vw, 28px)',
                    fontWeight: 700,
                    margin: 0,
                    color: EDITORIAL_TOKENS.ink,
                    textAlign: 'center',
                  }}
                >
                  {customFeature?.title || featuredProps?.title}
                </p>
              </div>
            )}

            <div className="cr-opener-caption">
              <Link
                href={customFeature?.href || `/event/${featuredEvent!.id}`}
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <h2
                  style={{
                    fontFamily: EDITORIAL_TOKENS.serif,
                    fontSize: 'clamp(22px, 2.5vw, 28px)',
                    lineHeight: 1.32,
                    fontWeight: 700,
                    margin: 0,
                    color: EDITORIAL_TOKENS.ink,
                  }}
                >
                  {customFeature?.title || featuredProps!.title}
                </h2>
              </Link>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', fontSize: 13, color: EDITORIAL_TOKENS.sub }}>
                <span className="font-editorial-mono" style={{ color: EDITORIAL_TOKENS.teal, fontWeight: 500 }}>
                  {customFeature?.meta || featuredProps!.dates}
                </span>
                {!customFeature && featuredProps && (
                  <>
                    <span>·</span>
                    <span>{[featuredProps.region, featuredProps.venue].filter(Boolean).join(' ')}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 右 40%：本週快速看點（3 則精選標題＋日期）與簡短投稿邀請 */}
          <aside className="cr-opener-aside">
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingBottom: 10,
                  borderBottom: `1px solid ${EDITORIAL_TOKENS.ink}`,
                }}
              >
                <span
                  style={{
                    fontFamily: EDITORIAL_TOKENS.serif,
                    fontSize: 15,
                    fontWeight: 700,
                    color: EDITORIAL_TOKENS.ink,
                    letterSpacing: '0.06em',
                  }}
                >
                  本週快速看點
                </span>
                <span className="cr-vertical-stamp" style={{ fontSize: 11, letterSpacing: '0.14em' }}>
                  看點
                </span>
              </div>

              <div className="cr-opener-list">
                {quickPicks.map(ev => {
                  const p = getEventDisplayProps(ev);
                  return (
                    <Link key={ev.id} href={`/event/${ev.id}`} className="cr-opener-item">
                      <span
                        className="font-editorial-mono"
                        style={{ fontSize: 12, color: EDITORIAL_TOKENS.teal, fontWeight: 500 }}
                      >
                        {p.dates}
                        {p.region ? ` · ${p.region}` : ''}
                      </span>
                      <span
                        style={{
                          fontFamily: EDITORIAL_TOKENS.serif,
                          fontSize: 15,
                          fontWeight: 600,
                          lineHeight: 1.45,
                          color: EDITORIAL_TOKENS.ink,
                        }}
                      >
                        {ev.title}
                      </span>
                    </Link>
                  );
                })}
                {quickPicks.length === 0 && (
                  <p style={{ fontSize: 14, color: EDITORIAL_TOKENS.sub, margin: '12px 0 0' }}>
                    目前檔期活動已精選於左側封面，更多場次歡迎調整篩選或免費投稿。
                  </p>
                )}
              </div>
            </div>

            <div
              style={{
                paddingTop: 12,
                borderTop: `1px dashed ${EDITORIAL_TOKENS.gridline}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                fontSize: 13,
              }}
            >
              <span style={{ color: EDITORIAL_TOKENS.sub }}>有新展演或講座消息？</span>
              <Link
                href="/submit-event"
                style={{
                  color: EDITORIAL_TOKENS.stamp,
                  fontWeight: 600,
                  textDecoration: 'underline',
                  textUnderlineOffset: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                投稿上報 →
              </Link>
            </div>
          </aside>
        </section>
      )}

      {/* ── 二、極簡線條頁籤篩選列（useTransition 即時過濾） ── */}
      <section
        id="tour-date-filter"
        style={{
          padding: '18px 0 16px',
          borderBottom: `1px solid ${EDITORIAL_TOKENS.gridline}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          opacity: isPending ? 0.75 : 1,
          transition: 'opacity 0.12s ease',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <span style={{ fontSize: 13, color: EDITORIAL_TOKENS.sub, letterSpacing: '0.08em' }}>
              我在臺東的日期
            </span>
            {isFiltering && (
              <span style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 13, color: EDITORIAL_TOKENS.teal, fontWeight: 500 }}>
                {formatDateMono(startDate)} – {formatDateMono(endDate)}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', maxWidth: 320 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                onSelect={(start, end) => startTransition(() => setTripDates(start, end))}
              />
            </div>
            {isFiltering && (
              <button
                type="button"
                className="cr-btn"
                onClick={() => startTransition(() => setTripDates('', ''))}
                style={{
                  fontSize: 13,
                  color: EDITORIAL_TOKENS.sub,
                  borderBottom: `1px solid ${EDITORIAL_TOKENS.gridline}`,
                  minHeight: 44,
                  flexShrink: 0,
                }}
              >
                清除
              </button>
            )}
          </div>
        </div>

        {/* 日期預設線條頁籤 */}
        <div className="no-scrollbar" style={{ display: 'flex', gap: 22, overflowX: 'auto' }}>
          {(
            [
              { key: 'all',     label: '全部檔期', onClick: () => startTransition(() => setTripDates('', '')) },
              { key: 'today',   label: '今天',     onClick: () => startTransition(() => setTripDates(TODAY, TODAY)) },
              { key: 'weekend', label: '本週末',   onClick: () => startTransition(() => setTripDates(weekend.start, weekend.end)) },
              { key: 'newyear', label: '跨年',     onClick: () => startTransition(() => setTripDates(newYearPreset.start, newYearPreset.end)) },
              { key: 'lny',     label: '春節',     onClick: () => startTransition(() => setTripDates(lunarNewYearPreset.start, lunarNewYearPreset.end)) },
            ] as const
          ).map(({ key, label, onClick }) => (
            <button
              key={key}
              type="button"
              className="cr-btn"
              onClick={onClick}
              style={tabLinkStyle(activePreset === key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 手機收合進階篩選 */}
        <button
          type="button"
          className="cr-btn cr-filter-toggle"
          onClick={() => setShowMoreFilters(prev => !prev)}
          aria-expanded={showMoreFilters}
          style={{
            fontSize: 13,
            color: (districtFilter !== 'all' || viewMode !== 'all') ? EDITORIAL_TOKENS.teal : EDITORIAL_TOKENS.sub,
            minHeight: 44,
            alignItems: 'center',
            gap: 6,
            width: 'fit-content',
          }}
        >
          <span>{showMoreFilters ? '收合地區與類型' : '篩選地區與類型'}</span>
          {(districtFilter !== 'all' || viewMode !== 'all') && <span>· 已篩選</span>}
        </button>

        {/* 地區與類型線條頁籤 */}
        <div className={showMoreFilters ? 'cr-filter-more is-open no-scrollbar' : 'cr-filter-more no-scrollbar'}>
          <div className="no-scrollbar" style={{ display: 'flex', gap: 18, overflowX: 'auto', alignItems: 'center', maxWidth: '100%' }}>
            <span style={{ fontSize: 12, color: EDITORIAL_TOKENS.sub, letterSpacing: '0.1em', flexShrink: 0 }}>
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
                onClick={() => startTransition(() => setDistrictFilter(key))}
                style={tabLinkStyle(districtFilter === key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div id="tour-event-type-filter" className="no-scrollbar" style={{ display: 'flex', gap: 18, overflowX: 'auto', alignItems: 'center', maxWidth: '100%' }}>
            <span style={{ fontSize: 12, color: EDITORIAL_TOKENS.sub, letterSpacing: '0.1em', flexShrink: 0 }}>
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
                onClick={() => startTransition(() => setViewMode(key))}
                style={tabLinkStyle(viewMode === key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── 三、藝文雙週報等高水平目錄 ── */}
      <section style={{ paddingTop: 28 }}>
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
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <span
              style={{
                fontFamily: EDITORIAL_TOKENS.serif,
                fontSize: 18,
                fontWeight: 700,
                color: EDITORIAL_TOKENS.ink,
                letterSpacing: '0.06em',
              }}
            >
              {showArchive
                ? '過往活動存檔'
                : isFiltering
                  ? '停留期間活動目錄'
                  : '當期活動目錄'}
            </span>
            <span className="font-editorial-mono" style={{ fontSize: 12, color: EDITORIAL_TOKENS.sub }}>
              共 {showArchive ? filteredArchivedEvents.length : catalogEvents.length} 則
            </span>
          </div>

          {archivedEvents.length > 0 && (
            <button
              type="button"
              className="cr-btn"
              onClick={() => startTransition(() => {
                setOpenEventId(null);
                setShowArchive(prev => !prev);
              })}
              style={{
                fontSize: 13,
                color: showArchive ? EDITORIAL_TOKENS.teal : EDITORIAL_TOKENS.sub,
                borderBottom: `1px solid ${showArchive ? EDITORIAL_TOKENS.teal : EDITORIAL_TOKENS.gridline}`,
                paddingBottom: 2,
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              {showArchive ? '← 返回當期活動' : `過往活動存檔（${archivedEvents.length}）`}
            </button>
          )}
        </div>

        {showArchive ? (
          filteredArchivedEvents.length === 0 ? (
            <div style={{ padding: '48px 0', borderTop: `1px solid ${EDITORIAL_TOKENS.gridline}`, color: EDITORIAL_TOKENS.sub, fontSize: 15 }}>
              目前尚無符合篩選條件的過往活動存檔。
            </div>
          ) : (
            <div id="tour-event-grid" className="cr-catalog-list">
              {filteredArchivedEvents.map((ev, idx) => {
                const item = getEventDisplayProps(ev);
                const isOpen = openEventId === ev.id;
                const isSaved = plannedEvents.some(p => p.id === ev.id);

                return (
                  <React.Fragment key={ev.id}>
                    <EditorialEventItem
                      event={item}
                      highlight={false}
                      dimmed={false}
                      statusLabel="已結束 · 活動存檔"
                      isOpen={isOpen}
                      isSaved={isSaved}
                      onToggleOpen={() => setOpenEventId(isOpen ? null : ev.id)}
                      onToggleSave={() => handleToggleSave(ev)}
                      onMouseEnter={() => setHoveredEventId(ev.id)}
                      onMouseLeave={() => setHoveredEventId(null)}
                      detailNode={renderDetailNode(ev)}
                    />
                    {(idx + 1) % 5 === 0 && <EditorialInterlude />}
                  </React.Fragment>
                );
              })}
            </div>
          )
        ) : currentEvents.length === 0 ? (
          <div style={{ padding: '48px 0', borderTop: `1px solid ${EDITORIAL_TOKENS.gridline}`, color: EDITORIAL_TOKENS.sub, fontSize: 15 }}>
            這段期間暫無符合條件的活動，請試著調整日期或篩選條件。
          </div>
        ) : (
          <div id="tour-event-grid" className="cr-catalog-list">
            {catalogEvents.map((ev, idx) => {
              const item = getEventDisplayProps(ev);
              const isOpen = openEventId === ev.id;
              const isSaved = plannedEvents.some(p => p.id === ev.id);

              return (
                <React.Fragment key={ev.id}>
                  <EditorialEventItem
                    event={item}
                    highlight={item.highlight}
                    dimmed={item.dimmed}
                    statusLabel={item.statusLabel}
                    isOpen={isOpen}
                    isSaved={isSaved}
                    onToggleOpen={() => setOpenEventId(isOpen ? null : ev.id)}
                    onToggleSave={() => handleToggleSave(ev)}
                    onMouseEnter={() => setHoveredEventId(ev.id)}
                    onMouseLeave={() => setHoveredEventId(null)}
                    detailNode={renderDetailNode(ev)}
                  />
                  {/* 每列出 5 則活動穿插一條編輯部徵稿小廣告 */}
                  {(idx + 1) % 5 === 0 && <EditorialInterlude />}
                </React.Fragment>
              );
            })}
          </div>
        )}

        {/* 若多留幾天 */}
        {!showArchive && isFiltering && missedEvents.length > 0 && (
          <div style={{ marginTop: 48, paddingTop: 28, borderTop: `1px solid ${EDITORIAL_TOKENS.ink}` }}>
            <h3 style={{ fontFamily: EDITORIAL_TOKENS.serif, fontSize: 20, fontWeight: 700, margin: '0 0 14px', color: EDITORIAL_TOKENS.ink }}>
              若多留幾天，還可以遇見
            </h3>
            <div className="cr-catalog-list">
              {missedEvents.map(ev => {
                const item = getEventDisplayProps(ev);
                const isOpen = openEventId === ev.id;
                const isSaved = plannedEvents.some(p => p.id === ev.id);
                return (
                  <EditorialEventItem
                    key={ev.id}
                    event={item}
                    highlight={false}
                    dimmed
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
      {/* <section style={{ marginTop: 56, paddingTop: 32, borderTop: `1px solid ${EDITORIAL_TOKENS.gridline}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
          <span style={{ fontSize: 12, letterSpacing: '0.18em', color: EDITORIAL_TOKENS.sub }}>
            場域分布
          </span>
        </div>
        <div style={{ position: 'relative', width: '100%', height: 380, overflow: 'hidden' }}>
          <EventsMapDynamic events={currentEvents} />
        </div>
      </section> */}
    </>
  );
}
