'use client';

import { createClient } from '@supabase/supabase-js';
import { useItineraryStore } from '@/store/useItineraryStore';
import Link from 'next/link';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);
import {
  MapPin, Calendar, ArrowLeft, Trash2, Map as MapIcon,
  GripVertical, Ticket, AlertTriangle, FileText, X, Clock, Car, BedDouble,
  ExternalLink, PackageOpen, Camera, CalendarPlus, Loader2, Ban, Lock,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, Fragment, useRef, useState } from 'react';
import { downloadICS, downloadReportImage, downloadItineraryICS, buildGoogleCalendarUrl } from '@/lib/itinerary-export';
import { getLocalYYYYMMDD, buildTripDateRange } from '@/lib/tripDates';
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd';
import type { PlannedEvent } from '@/types';
import { submitEvent } from '../actions/submitEvent';
import { ITINERARY_TOUR_KEY_V3 } from '@/lib/tourConfig';
import MobileTimeline from '@/components/MobileTimeline';
import EventDetailModal from '@/components/EventDetailModal';
import { useAffiliateLinks } from '@/hooks/useAffiliateLinks';
import { buildAgodaUrl } from '@/lib/agoda';
import { buildKlookUrl } from '@/lib/klook';

const MapComponent = dynamic(
  () => import('@/components/ItineraryMap'),
  { ssr: false, loading: () => <div className="flex h-full items-center justify-center text-gray-500 font-bold bg-gray-100 rounded-3xl">地圖載入中...</div> }
);

// ── 常數 ──────────────────────────────────────────────────────────────────────

const STAY_LABELS: Record<number, string> = {
  30: '30 分鐘', 60: '1 小時', 90: '1.5 小時',
  120: '2 小時', 180: '3 小時', 240: '半天',
};

const WEEKDAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

const EXHIBITION_TIME_OPTIONS = [
  '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
];


const RESOURCE_CARD_CONFIG = [
  { key: 'transport',     icon: '01', title: '台東租車 / 租機車', iconBg: 'bg-[#F2EFE9]' },
  { key: 'accommodation', icon: '02', title: '台東特色住宿',       iconBg: 'bg-[#F2EFE9]' },
  { key: 'tickets',       icon: '03', title: '活動購票優惠',       iconBg: 'bg-[#F2EFE9]' },
] as const;

const HUMOR_SUBTITLES: Record<string, string> = {
  transport:     '請租車，我們沒有山豬可以騎',
  accommodation: '石板屋不是人人都能住',
  tickets:       '台東專屬好康',
};

// ── 工具函式 ──────────────────────────────────────────────────────────────────


/**
 * Task 2：標籤格式 → MM/DD (週X) 第N天
 * 使用 new Date(year, month-1, day) 避免 UTC 時區偏移問題
 */
const formatTabLabel = (dateStr: string, index: number): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return `${mm}/${dd} (${WEEKDAYS[date.getDay()]}) 第${index + 1}天`;
};

/**
 * Task 3：行程卡片日期嚴格對齊 assigned_date
 * 格式：YYYY/MM/DD (第N天)
 */
const formatAssignedDate = (assignedDate: string, tripDates: string[]): string => {
  const idx = tripDates.indexOf(assignedDate);
  const dayNum = idx >= 0 ? idx + 1 : '?';
  return `${assignedDate.replace(/-/g, '/')} (第${dayNum}天)`;
};

/**
 * 展覽日期區間標籤：「3月30日 – 6月28日」
 * 用於行程卡片顯示展覽的彈性參訪範圍。
 */
const formatExhibitionRange = (startISO: string, endDate: string): string => {
  const [, sm, sd] = startISO.substring(0, 10).split('-').map(Number);
  const [, em, ed] = endDate.split('-').map(Number);
  return `${sm}月${sd}日 – ${em}月${ed}日`;
};

/**
 * 硬排警告：判斷 assigned_date 是否落在活動的實際演出日期範圍外
 * 使用 YYYY-MM-DD 字串比對，規避時區問題
 */
const getIsHardScheduled = (event: PlannedEvent): boolean => {
  const assigned = event.assigned_date;
  const eStart   = toTaipeiDate(event.start_time);
  // 優先用 end_date（跨日展覽），其次取 end_time 台灣日期，最後退回 start 當天
  const eEnd     = event.end_date
    ?? (event.end_time ? toTaipeiDate(event.end_time) : eStart);
  return assigned < eStart || assigned > eEnd;
};


const isExhibition = (event: PlannedEvent): boolean =>
  event.category === '展覽';

/**
 * ISO 時間字串 → 台灣時區 HH:MM（24h）
 *
 * Supabase 的 timestamptz 欄位統一以 UTC 回傳（例如台灣 10:00 存成 02:00+00:00）。
 * 直接做 substring(11,16) 只會拿到 UTC 時間，必須透過 Date + Intl 轉換。
 * 使用 en-GB locale 確保跨瀏覽器皆輸出 "HH:MM" 格式（無 AM/PM）。
 */
const toTaipeiHHMM = (iso: string): string => {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '00:00';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Taipei',
    hour:     '2-digit',
    minute:   '2-digit',
    hour12:   false,
  }).formatToParts(date);
  const h = parts.find(p => p.type === 'hour')?.value   ?? '00';
  const m = parts.find(p => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
};

/** ISO 字串 → 台灣時區的 YYYY-MM-DD，規避 UTC 午夜前後跨日誤判 */
const toTaipeiDate = (iso: string): string => {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return iso.substring(0, 10);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const y = parts.find(p => p.type === 'year')?.value  ?? '';
  const mo = parts.find(p => p.type === 'month')?.value ?? '';
  const d = parts.find(p => p.type === 'day')?.value   ?? '';
  return `${y}-${mo}-${d}`;
};

/**
 * 取活動的有效排序時間（HH:MM，台灣時區）：
 * 1. visit_time（使用者自訂展覽前往時間）
 * 2. start_time 轉換台灣時區後的時間部分
 * 3. 無法取得時 fallback '00:00'
 */
const getEffectiveSortTime = (event: PlannedEvent): string => {
  if (event.visit_time) return event.visit_time;
  if (event.start_time) return toTaipeiHHMM(event.start_time);
  return '00:00';
};

const isFixedEvent = (event: PlannedEvent): boolean =>
  event.category !== '展覽' || event.time_type === '單日活動';

// ── 行程時間智慧系統 ──────────────────────────────────────────────────────────

/**
 * 取活動有效開始 HH:MM（台灣時區）；
 * 轉換後為 00:00 或來源為空時回傳 null（不參與衝突計算）。
 */
const getStartHHMM = (event: PlannedEvent): string | null => {
  if (event.visit_time) return event.visit_time;
  if (!event.start_time) return null;
  const t = toTaipeiHHMM(event.start_time);
  if (t === '00:00') return null;
  return t;
};

/** HH:MM → 分鐘數 */
const hhmmToMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** 分鐘數 → HH:MM（不跨日，超過 23:59 截斷） */
const minToHHMM = (min: number): string => {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

/**
 * 估算兩地移動時間（分鐘）
 * 以直線距離 / 30 km/h（台東市區含停車），最少 10 分鐘。
 * 1° lat ≈ 111 km；1° lon ≈ 80 km（北緯 23°）
 */
const mockTravelTime = (a: PlannedEvent, b: PlannedEvent): number => {
  if (a.latitude == null || a.longitude == null || b.latitude == null || b.longitude == null) return 20;
  const dLat = (b.latitude  - a.latitude)  * 111;
  const dLon = (b.longitude - a.longitude) * 80;
  const distKm = Math.sqrt(dLat ** 2 + dLon ** 2);
  return Math.max(10, Math.round((distKm / 30) * 60));
};

interface GapWarning {
  afterIndex: number;     // 在第 afterIndex 張卡片之後顯示警告
  conflictMinutes: number;
  travelMinutes: number;
}

/**
 * 計算同一天行程中的時間衝突清單。
 *
 * @param items          當天已排序的活動列表
 * @param realTravelMins Directions API 回傳的各 leg 實際車程（分鐘），
 *                       長度 = items.length - 1。API 尚未回應時傳 []，
 *                       此時自動降級使用 mockTravelTime 估算。
 */
const calculateTimeOverlaps = (events: PlannedEvent[]): Set<string> => {
  const overlapping = new Set<string>();
  const getRange = (e: PlannedEvent): [number, number] | null => {
    const start = getStartHHMM(e);
    if (!start) return null;
    const s = hhmmToMin(start);
    return [s, s + (e.stay_duration ?? 60)];
  };
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      const a = getRange(events[i]);
      const b = getRange(events[j]);
      if (!a || !b) continue;
      if (a[0] < b[1] && a[1] > b[0]) {
        overlapping.add(events[i].id);
        overlapping.add(events[j].id);
      }
    }
  }
  return overlapping;
};

const calculateItineraryGaps = (items: PlannedEvent[], realTravelMins: number[] = []): GapWarning[] => {
  const warnings: GapWarning[] = [];
  for (let i = 0; i < items.length - 1; i++) {
    const a = items[i];
    const b = items[i + 1];
    const aStart = getStartHHMM(a);
    const bStart = getStartHHMM(b);
    if (!aStart || !bStart) continue;
    const aEndMin   = hhmmToMin(aStart) + (a.stay_duration ?? 60);
    const bStartMin = hhmmToMin(bStart);
    // 優先使用真實車程（Directions API leg）；API 尚未回應時降級至直線估算
    const travel = (realTravelMins[i] != null) ? realTravelMins[i] : mockTravelTime(a, b);
    const slack  = bStartMin - (aEndMin + travel);
    if (slack < 0) {
      warnings.push({ afterIndex: i, conflictMinutes: -slack, travelMinutes: travel });
    }
  }
  return warnings;
};

// ── 主元件 ────────────────────────────────────────────────────────────────────

export default function ItineraryPage() {
  const {
    plannedEvents, removeEvent, reorderEvents,
    updateEventDate, updateVisitTime, tripStartDate, tripEndDate, setTripDates,
    pendingJumpToDate, setPendingJumpToDate,
  } = useItineraryStore();

  const [isMounted,        setIsMounted]        = useState(false);
  const [activeDate,       setActiveDate]       = useState<string>('');
  const [showReport,       setShowReport]       = useState(false);
  const [showMap,          setShowMap]          = useState(false);
  const [mobileRouteOpen,  setMobileRouteOpen]  = useState(false);
  const [isCapturing,         setIsCapturing]         = useState(false);
  const [postcardPreviewUrl,  setPostcardPreviewUrl]  = useState<string | null>(null);
  // Bug 2：行程清單點擊活動時，通知地圖高亮對應 Marker
  const [selectedEventId,  setSelectedEventId]  = useState<string | null>(null);
  // Directions API 各 leg 實際車程（分鐘），由 ItineraryMap 回傳，用於精準衝突分析
  const [legDurations,     setLegDurations]     = useState<number[]>([]);
  const [isLiked,           setIsLiked]           = useState(false);
  const [likeCount,         setLikeCount]         = useState<number>(0);
  const [feedbackText,      setFeedbackText]      = useState('');
  const [feedbackSent,      setFeedbackSent]      = useState(false);

  const affiliateLinks = useAffiliateLinks();
  const [isFeedbackLoading, setIsFeedbackLoading] = useState(false);
  const [feedbackError,     setFeedbackError]     = useState(false);
  const [showSubmitModal,   setShowSubmitModal]   = useState(false);
  const [submitForm,        setSubmitForm]        = useState({ name: '', time: '', location: '', description: '', image_url: '', comments: '' });
  const [submitStatus,      setSubmitStatus]      = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [submitErrorMsg,    setSubmitErrorMsg]    = useState('');
  const [mockTourEvents,    setMockTourEvents]    = useState<PlannedEvent[]>([]);
  const [isDesktop,         setIsDesktop]         = useState<boolean | null>(null);
  const [detailEvent,       setDetailEvent]       = useState<PlannedEvent | null>(null);
  const handleCloseDetail = useCallback(() => setDetailEvent(null), []);
  const reportCardRef    = useRef<HTMLDivElement>(null);
  const postcardRef      = useRef<HTMLDivElement>(null);
  const mapContainerRef  = useRef<HTMLDivElement>(null);
  // Toast 通知（取代舊的 warningModal）
  const [toasts, setToasts] = useState<Array<{ id: number; message: string }>>([]);
  const showToast = useCallback((message: string) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500);
  }, []);

  // 自動延長行程後跳轉到新增日期 Tab（由首頁「加入行程」的自動延長功能觸發）
  useEffect(() => {
    if (!pendingJumpToDate) return;
    setActiveDate(pendingJumpToDate);
    setPendingJumpToDate(null);
  }, [pendingJumpToDate, setPendingJumpToDate]);

  // Task 2：active tab 自動捲入視野
  const activeTabRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeDate]);

  useEffect(() => { setIsMounted(true); }, []);

  // 偵測視窗寬度，設定 isDesktop（安全：只在 client 執行）
  useEffect(() => {
    setIsDesktop(window.innerWidth >= 768);
    const handler = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  // 手機版：首次訪問且無行程日期時，自動預設今天（方便新手直接開始規劃）
  useEffect(() => {
    if (isDesktop === null || isDesktop) return;
    if (!tripStartDate) {
      const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
      setTripDates(today, today);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop]);

  // 導引結束（driver.js 完成/略過）時清除 mock 假資料
  useEffect(() => {
    const handler = () => setMockTourEvents([]);
    window.addEventListener('cultrRoute:tourDestroyed', handler);
    return () => window.removeEventListener('cultrRoute:tourDestroyed', handler);
  }, []);


  // 掛載時從 app_stats 讀取累計總讚數
  useEffect(() => {
    supabase
      .from('app_stats')
      .select('total_likes')
      .eq('id', 1)
      .single()
      .then(({ data }) => { if (data?.total_likes != null) setLikeCount(data.total_likes); });
  }, []);

  // ── 動態日期區間：合併旅程設定 + 所有活動日期，自動延伸 Tabs ─────────────────
  const sortedDates = buildTripDateRange(tripStartDate, tripEndDate, plannedEvents.map(e => e.assigned_date));
  const actualActiveDate = sortedDates.includes(activeDate)
    ? activeDate
    : (sortedDates[0] ?? '');

  // 切換日期時清空車程資料並收起地圖，避免舊路線閃現
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setLegDurations([]); setShowMap(false); }, [actualActiveDate]);

  // 新手導引假資料注入：tour 未完成 且 當天無有效活動時自動插入兩筆示範資料
  useEffect(() => {
    if (!isMounted || !actualActiveDate) return;
    if (localStorage.getItem(ITINERARY_TOUR_KEY_V3)) return;
    const hasReal = plannedEvents.some(e =>
      e.assigned_date === actualActiveDate &&
      e.latitude != null && e.longitude != null &&
      (e.venue_name?.trim().length ?? 0) >= 2 &&
      !e.venue_name.includes('待定')
    );
    if (hasReal) { setMockTourEvents([]); return; }
    const base = `${actualActiveDate}T09:00:00+08:00`;
    setMockTourEvents([
      {
        id: 'mock-1', title: '👉 [新手任務] 按住這張卡片，試著上下拖拉排序！',
        description: '', vibe_tags: [], weather_resilience: 3, is_free: true,
        start_time: base, venue_name: '台東火車站', address: '台東市鐵花路369號',
        latitude: 22.7999, longitude: 121.1208,
        assigned_date: actualActiveDate, stay_duration: 60,
      },
      {
        id: 'mock-2', title: '🗺️ [新手任務] 排好後，點擊最下方的按鈕生成路線！',
        description: '', vibe_tags: [], weather_resilience: 3, is_free: true,
        start_time: `${actualActiveDate}T14:00:00+08:00`, venue_name: '台東海濱公園', address: '台東市大同路',
        latitude: 22.7553, longitude: 121.1514,
        assigned_date: actualActiveDate, stay_duration: 90,
      },
      {
        id: 'mock-3', title: '🖼️ [示範] 展覽卡片 — 點「我打算幾點去？」選個時間，我就自動插隊排好！',
        description: '', vibe_tags: [], weather_resilience: 5, is_free: true,
        category: '展覽',
        start_time: `${actualActiveDate}T09:00:00+08:00`,
        end_time: `${actualActiveDate}T17:00:00+08:00`,
        end_date: actualActiveDate,
        venue_name: '台東縣立美術館', address: '台東市新生路1號',
        latitude: 22.7524, longitude: 121.1509,
        assigned_date: actualActiveDate, stay_duration: 120,
      },
    ]);
  }, [isMounted, actualActiveDate, plannedEvents]);

  // ── 容錯：偵測 assigned_date 不在 sortedDates 內的活動（動態範圍下理論上不存在）
  const unassignedEvents: PlannedEvent[] = plannedEvents.filter(
    e => !sortedDates.includes(e.assigned_date)
  );

  // ── 空狀態引導 ──────────────────────────────────────────────────────────────
  const datesWithEvents  = sortedDates.filter(d => plannedEvents.some(e => e.assigned_date === d));
  const nearestDateWithEvents = datesWithEvents.length > 0
    ? datesWithEvents.reduce((nearest, d) => {
        const dn = Math.abs(new Date(nearest).getTime() - new Date(actualActiveDate).getTime());
        const dd = Math.abs(new Date(d).getTime()       - new Date(actualActiveDate).getTime());
        return dd < dn ? d : nearest;
      })
    : null;

  // ── 事件處理 ────────────────────────────────────────────────────────────────

  /**
   * 日期變更防呆（移至選單 / 未來跨日 DnD 共用此函式）
   *
   * 規則：
   *  1. 同日 → 無操作（應走 reorderEvents）
   *  2. 單次性活動（非展覽）→ 硬阻擋，Toast 警告
   *  3. 展覽 → 目標日期必須落在展期 [start_date, end_date] 內，否則 Toast 警告
   */
  const handleDateChange = (event: PlannedEvent, newDateStr: string) => {
    if (newDateStr === event.assigned_date) return;

    if (isFixedEvent(event)) {
      showToast('此為固定活動，無法更改日期');
      return;
    }

    // 展覽：驗證目標日期落在展期範圍內（台灣時區日期，避免清晨跨日誤判）
    const eventStartStr = toTaipeiDate(event.start_time);
    const eventEndStr   = event.end_date
      ?? (event.end_time ? toTaipeiDate(event.end_time) : eventStartStr);

    if (newDateStr < eventStartStr || newDateStr > eventEndStr) {
      showToast('該日期不在展覽期間內');
      return;
    }

    updateEventDate(event.id, newDateStr);
  };

  const handleDismissPostcardPreview = () => {
    if (postcardPreviewUrl) {
      URL.revokeObjectURL(postcardPreviewUrl);
      setPostcardPreviewUrl(null);
    }
  };

  const handleDownloadImage = () => {
    if (!postcardRef.current || isCapturing) return;
    const safetyTimer = setTimeout(() => setIsCapturing(false), 15_000);
    downloadReportImage(
      postcardRef.current,
      () => setIsCapturing(true),
      () => { clearTimeout(safetyTimer); setIsCapturing(false); },
      undefined,
      (url) => setPostcardPreviewUrl(url),
    );
  };

  const handleAddToCalendar = () => {
    if (plannedEvents.length === 0) return;
    // 強制開啟 Google Calendar（繞過 iOS 自動導向 Apple Calendar 的問題）
    plannedEvents.forEach(event => {
      window.open(buildGoogleCalendarUrl(event), '_blank', 'noopener');
    });
  };

  const handleExportICS = () => downloadICS(plannedEvents);

  // 生成路線圖：顯示地圖並平滑捲回頂部讓使用者立刻看到地圖
  const handleGenerateMap = () => {
    setShowMap(true);
    // 等 React 渲染完成後再捲動，確保地圖容器已出現在 DOM
    requestAnimationFrame(() => {
      mapContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  // 按讚：Optimistic UI → 先更新本地，再呼叫 increment_like() RPC；失敗時回滾
  const handleLike = async () => {
    if (isLiked) return;
    setIsLiked(true);
    setLikeCount(prev => prev + 1);
    const { error } = await supabase.rpc('increment_like');
    if (error) {
      setIsLiked(false);
      setLikeCount(prev => prev - 1);
    }
  };

  const handleFeedbackSubmit = async () => {
    if (!feedbackText.trim() || isFeedbackLoading) return;
    setIsFeedbackLoading(true);
    setFeedbackError(false);
    const { error } = await supabase.from('feedbacks').insert({ content: feedbackText.trim() });
    setIsFeedbackLoading(false);
    if (error) {
      setFeedbackError(true);
    } else {
      setFeedbackSent(true);
      setFeedbackText('');
    }
  };

  const handleSubmitEvent = async () => {
    if (!submitForm.name.trim() || !submitForm.time.trim() || !submitForm.location.trim() || !submitForm.description.trim()) return;
    setSubmitStatus('loading');
    setSubmitErrorMsg('');
    try {
      const result = await submitEvent(submitForm);
      if (result.error) { setSubmitStatus('error'); setSubmitErrorMsg(result.error); return; }
      setSubmitStatus('success');
    } catch {
      setSubmitStatus('error');
      setSubmitErrorMsg('送出失敗，請稍後再試。');
    }
  };

  // 當天所有活動（無地理篩選）：供清單顯示、DnD 排序、時間衝突計算使用
  // 若為新手導引且當天無真實活動，末尾合併 mockTourEvents 示範資料
  const currentDayEvents = [
    ...plannedEvents.filter(e => e.assigned_date === actualActiveDate),
    ...mockTourEvents,
  ].sort((a, b) => getEffectiveSortTime(a).localeCompare(getEffectiveSortTime(b)));

  // 地圖專用子集：過濾掉缺座標或地點名稱無效的活動
  const isMapReady = (e: PlannedEvent) => {
    if (e.latitude == null || e.longitude == null) return false;
    const vn = (e.venue_name ?? '').trim();
    return vn.length >= 2 && !vn.includes('待定');
  };
  const currentDayMapEvents = currentDayEvents.filter(isMapReady);

  // 衝突警告（derived，每次 render 重算）
  // legDurations：由 ItineraryMap Directions API 回傳的真實車程；未就緒時降級至估算
  const gapWarnings = calculateItineraryGaps(currentDayEvents, legDurations);
  const conflictSet = new Set(gapWarnings.map(w => w.afterIndex));
  const overlapSet  = calculateTimeOverlaps(currentDayEvents);

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    const srcIdx = result.source.index;
    const dstIdx = result.destination.index;
    if (srcIdx === dstIdx) return;

    // Fixed Event 安全防線（isDragDisabled 已擋在 UI 層，此處雙重保險）
    const movedEvent = currentDayEvents[srcIdx];
    if (isFixedEvent(movedEvent)) return;

    // ── 彈性活動時間槽自動繼承 ──────────────────────────────────────────────
    // 固定活動（Fixed Event）永遠保持原本時間，不參與時間槽重分配。
    // 只有「彈性活動」的時間槽才可互換，確保固定場次不被意外移位。
    //
    // 步驟：
    //  1. 分離固定與彈性活動，各自取時間槽
    //  2. 僅對彈性活動陣列執行元素換位
    //  3. 彈性活動的時間槽依序重新賦值
    //  → 下次 render getEffectiveSortTime 自動重排，固定活動位置不變

    const flexEvents  = currentDayEvents.filter(e => !isFixedEvent(e));
    const flexSlots   = flexEvents.map(e => getEffectiveSortTime(e)).sort();

    const flexSrcIdx  = flexEvents.findIndex(e => e.id === movedEvent.id);
    // 計算目標在彈性清單中的位置（去除固定活動後的相對位置）
    const flexDstIdx  = Math.min(
      currentDayEvents.slice(0, dstIdx + 1).filter(e => !isFixedEvent(e)).length - 1,
      flexEvents.length - 1,
    );

    if (flexSrcIdx < 0) return;

    const reorderedFlex = [...flexEvents];
    const [movedFlex]   = reorderedFlex.splice(flexSrcIdx, 1);
    reorderedFlex.splice(Math.max(0, flexDstIdx), 0, movedFlex);

    reorderedFlex.forEach((event, i) => {
      if (flexSlots[i] !== getEffectiveSortTime(event)) {
        updateVisitTime(event.id, flexSlots[i]);
      }
    });

    if (showMap) setLegDurations([]);
  };


  if (!isMounted) return null;

  return (
    <main className="min-h-[100dvh] bg-[#f8f6f0] relative">

      {/* ── Toast 通知（日期變更防呆） ────────────────────────────────────────── */}
      <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 items-center pointer-events-none w-full max-w-xs px-4">
        {toasts.map(t => (
          <div
            key={t.id}
            className="flex items-center gap-3 px-4 py-3 rounded-full bg-slate-800 text-slate-50 shadow-lg border border-slate-700/50 w-full"
          >
            <div className="flex items-center justify-center w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 shrink-0">
              <Lock size={14} />
            </div>
            <span className="text-sm font-medium tracking-wide">{t.message}</span>
          </div>
        ))}
      </div>

      {/* ── 活動詳情 Modal（桌機卡片點擊觸發）────────────────────────────── */}
      {detailEvent && (
        <EventDetailModal
          event={detailEvent}
          onClose={handleCloseDetail}
        />
      )}

      {/* ── 完整行程報告 Modal ─────────────────────────────────────────────── */}
      {showReport && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-start justify-center p-4 overflow-y-auto backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8">
            {/* ↓ ref 掛在此 div，截圖範圍 = 標題列 + 內容，不含 Footer 按鈕 */}
            <div ref={reportCardRef}>
            <div className="flex items-center justify-between p-6 border-b border-stone-100 sticky top-0 bg-white rounded-t-2xl z-10">
              <h2 className="text-lg font-medium tracking-wide text-stone-800 flex items-center gap-2.5">
                <FileText size={18} className="text-stone-400" />
                完整行程報告
              </h2>
              <button onClick={() => setShowReport(false)} className="p-2 text-stone-400 hover:bg-stone-100 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-8">
              {plannedEvents.length === 0 ? (
                <p className="text-center text-stone-400 py-12">行程清單為空，請先從首頁加入活動。</p>
              ) : (
                sortedDates.map((date, dayIndex) => {
                  const dayEvents = plannedEvents
                    .filter(e => e.assigned_date === date)
                    .sort((a, b) => getEffectiveSortTime(a).localeCompare(getEffectiveSortTime(b)));
                  return (
                    <div key={date}>
                      {/* 天數標題：精緻 DAY N 標籤 + 日期文字 */}
                      <div className="flex items-center gap-3 mb-5">
                        <span className="bg-stone-100 text-stone-600 px-2.5 py-1 rounded text-xs font-medium tracking-widest uppercase shrink-0">
                          Day {dayIndex + 1}
                        </span>
                        <h3 className="font-medium text-stone-800">{formatTabLabel(date, dayIndex)}</h3>
                        <div className="flex-1 h-px bg-stone-100" />
                      </div>

                      {dayEvents.length === 0 ? (
                        <p className="text-stone-400 text-sm pl-2 italic">— 這天尚無安排</p>
                      ) : (
                        /* 垂直時間軸：極淡灰線 + 空心圓節點 */
                        <div className="ml-1 pl-7 border-l border-stone-200 space-y-3">
                          {dayEvents.map(event => (
                            <div key={event.id} className="relative">
                              {/* 空心節點 */}
                              <div className="absolute -left-[1.3rem] top-4 w-2.5 h-2.5 rounded-full border-2 border-stone-300 bg-white" />
                              {/* 活動卡片 */}
                              <div className="bg-white rounded-xl p-4 border border-stone-100 shadow-sm">
                                <h4 className="font-medium text-stone-900 text-sm leading-snug mb-2">{event.title}</h4>
                                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                                  {event.venue_name && (
                                    <span className="flex items-center gap-1.5 text-xs text-stone-500 min-w-0">
                                      <MapPin size={11} className="text-stone-400 shrink-0" />
                                      <span className="truncate">{event.venue_name}</span>
                                    </span>
                                  )}
                                  {isExhibition(event) ? (
                                    (() => {
                                      const hours = event.opening_hours ??
                                        (event.end_time
                                          ? `${toTaipeiHHMM(event.start_time)} – ${toTaipeiHHMM(event.end_time)}`
                                          : null);
                                      return hours ? (
                                        <span className="flex items-center gap-1.5 text-xs text-teal-600">
                                          <Clock size={11} className="shrink-0" />
                                          {hours}
                                        </span>
                                      ) : null;
                                    })()
                                  ) : (
                                    <span className="flex items-center gap-1.5 text-xs text-stone-500">
                                      <Clock size={11} className="text-stone-400 shrink-0" />
                                      停留 {STAY_LABELS[event.stay_duration ?? 90] ?? '1.5 小時'}
                                    </span>
                                  )}
                                  {event.ticket_url?.startsWith('http') && (
                                    <a href={event.ticket_url} target="_blank" rel="noopener noreferrer"
                                       className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-violet-700 bg-violet-50 border border-violet-200 rounded-md hover:bg-violet-100 transition-colors">
                                      <Ticket size={11} className="opacity-70 shrink-0" /> 票務資訊
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {/* 旅遊資源推薦 */}
              <div className="border-t border-dashed border-stone-200 pt-6">
                <h3 className="font-medium text-stone-700 mb-1 flex items-center gap-2">
                  <Car size={15} className="text-stone-400" />旅遊資源推薦
                </h3>
                <p className="text-xs text-stone-400 mb-4 pl-5">點擊連結將在新分頁開啟，協助您提前預訂交通與住宿</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {RESOURCE_CARD_CONFIG.map(card => {
                    const link = affiliateLinks.find(l => l.key === card.key);
                    const rawUrl = link?.url ?? null;
                    const title = link?.label ?? card.title;
                    const humor = HUMOR_SUBTITLES[card.key];

                    const startTime = `${actualActiveDate}T10:00:00`;
                    let href: string | null = null;
                    if (card.key === 'accommodation') {
                      const tripCheckIn  = sortedDates[0] ?? actualActiveDate;
                      const tripCheckOut = sortedDates[sortedDates.length - 1] ?? actualActiveDate;
                      href = buildAgodaUrl(tripCheckIn, tripCheckOut);
                      console.log('[行程資源卡 Agoda debug]', { UI顯示日期: actualActiveDate, checkIn: tripCheckIn, checkOut: tripCheckOut, 生成連結: href });
                    } else if (rawUrl) {
                      const klookType = card.key === 'transport' ? 'car' : 'ticket';
                      href = buildKlookUrl(rawUrl, startTime, undefined, klookType);
                      console.log('[行程資源卡 Klook debug]', { 卡片: card.key, UI顯示日期: actualActiveDate, startTime, 生成連結: href });
                    }

                    if (href) {
                      return (
                        <a key={card.key} href={href} target="_blank" rel="noopener noreferrer"
                           className="group flex items-center gap-3 p-3.5 bg-white border border-stone-100 rounded-xl hover:border-stone-200 hover:shadow-sm transition-all duration-200">
                          <div className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-base ${card.iconBg}`}>{card.icon}</div>
                          <div className="flex flex-col min-w-0">
                            <p className="text-sm font-medium text-stone-800 leading-tight truncate">{title}</p>
                            <p className="text-xs text-stone-400 mt-0.5 leading-snug">{humor}</p>
                          </div>
                          <ExternalLink size={13} className="shrink-0 ml-auto text-stone-300 group-hover:text-stone-500 transition-colors" />
                        </a>
                      );
                    }
                    return (
                      <div key={card.key} className="flex items-center gap-3 p-3.5 bg-white border border-stone-100 rounded-xl opacity-40 cursor-not-allowed">
                        <div className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-base ${card.iconBg}`}>{card.icon}</div>
                        <div className="flex flex-col min-w-0">
                          <p className="text-sm font-medium text-stone-800 leading-tight truncate">{card.title}</p>
                          <p className="text-xs text-stone-400 mt-0.5 leading-snug">{humor}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ── 溫馨提醒（截圖範圍內，下載圖片時同步保留）──────────────── */}
              {plannedEvents.length > 0 && (
                <div className="flex items-start gap-3 bg-stone-50 border border-stone-200 rounded-xl p-4">
                  <span className="text-base shrink-0 leading-none mt-0.5">💡</span>
                  <p className="text-sm text-stone-600 leading-relaxed">
                    <span className="font-medium">出發前提醒：</span>
                    記得確認並預訂台東的
                    <span className="font-medium">住宿</span>與
                    <span className="font-medium">交通（火車 / 租車）</span>。
                  </p>
                </div>
              )}
            </div>
            </div>{/* ↑ 關閉 reportCardRef wrapper */}

            {/* ── Modal Footer */}
            <div className="bg-stone-50/60 border-t border-stone-100 px-5 py-4 grid grid-cols-2 gap-2 rounded-b-2xl">
              <button
                onClick={handleDownloadImage}
                disabled={isCapturing || plannedEvents.length === 0}
                className="col-span-2 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm border border-stone-200 text-stone-600 hover:bg-stone-100 active:bg-stone-200 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isCapturing ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
                {isCapturing ? '製作中...' : '下載明信片'}
              </button>
              <button
                onClick={handleAddToCalendar}
                disabled={plannedEvents.length === 0}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-sm bg-stone-800 hover:bg-stone-700 active:bg-stone-900 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <CalendarPlus size={14} className="shrink-0" />
                Google 日曆
              </button>
              <button
                onClick={() => downloadItineraryICS(plannedEvents)}
                disabled={plannedEvents.length === 0}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-sm bg-stone-600 hover:bg-stone-500 active:bg-stone-700 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <CalendarPlus size={14} className="shrink-0" />
                Apple 日曆
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Header + Tab Bar ─────────────────────────────────────────────────── */}
      <header className="bg-[#FAF8F4] border-b border-[rgba(30,29,26,0.10)] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <Link href="/" className="min-h-[44px] min-w-[44px] flex items-center justify-center -ml-2 text-[#6E6A63] hover:text-[#1E1D1A] transition-colors">
              <ArrowLeft size={20} />
            </Link>
            <h1 className="font-serif font-bold text-xl text-[#1E1D1A] flex items-center gap-2">
              路線規劃
            </h1>
          </div>

          {/* 日期 Tab Bar：snap 水平滑動 */}
          <div id="tour-itinerary-tabs" className="hidden md:flex flex-1 min-w-0 relative">
            <div
              className="flex border-b border-[rgba(30,29,26,0.10)] overflow-x-auto scroll-smooth snap-x no-scrollbar gap-4"
            >
              {sortedDates.map((dateStr, index) => {
                const isActive = actualActiveDate === dateStr;
                return (
                  <button
                    key={dateStr}
                    ref={isActive ? activeTabRef : null}
                    onClick={() => setActiveDate(dateStr)}
                    className={[
                      'min-h-[44px] px-1 text-sm whitespace-nowrap shrink-0 snap-start transition-colors border-b-2 -mb-[1px]',
                      isActive
                        ? 'border-[#B85035] text-[#B85035] font-medium'
                        : 'border-transparent text-[#6E6A63] hover:text-[#1E1D1A]',
                    ].join(' ')}
                  >
                    {formatTabLabel(dateStr, index)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* ── Main Grid ────────────────────────────────────────────────────────── */}
      {/*
        RWD 雙軌佈局：
          手機（<lg）： 單欄垂直。order-1=地圖, order-2=左欄全部內容。
                        底部 Sticky 浮動按鈕負責「生成路線」。
          桌機（lg+）：  三欄 Grid。左欄（col-span-1）可捲動，右欄（col-span-2）sticky 固定地圖。
                        生成按鈕出現在左欄活動清單下方。
        pb-28 lg:pb-0：為手機 Sticky 按鈕留底部空間。
      */}
      <div className="max-w-7xl mx-auto px-6 mt-4 lg:mt-8 grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-8 lg:pb-0 lg:items-start" style={{ paddingBottom: 'calc(100px + env(safe-area-inset-bottom))' }}>

        {/* ── 左欄：活動清單 + 生成按鈕(桌機) + 匯出 + 導購 + Footer
            手機：order-2（地圖下方）  桌機：order-1（左側，可捲動）── */}
        <div id="tour-itinerary-events" className="order-2 lg:order-1 lg:col-span-1 flex flex-col gap-4 pb-4">

          {/* ── 手機：垂直時間軸 + DnD（MobileTimeline 元件）─────────────────── */}
          {isDesktop === false && (
            <MobileTimeline sortedDates={sortedDates} formatTabLabel={formatTabLabel} />
          )}

          {/* ── 桌機：單日 DnD 活動清單 ──────────────────────────────────────── */}
          {isDesktop !== false && (currentDayEvents.length === 0 ? (
            <div className="bg-[#F2EFE9] rounded-[2px] p-8 text-center border border-[rgba(30,29,26,0.10)]">
              <div className="w-10 h-10 bg-[#FAF8F4] text-[#6E6A63] border border-[rgba(30,29,26,0.10)] rounded-[2px] flex items-center justify-center mx-auto mb-3">
                <Calendar size={20} />
              </div>
              <h2 className="font-serif text-base font-bold text-[#1E1D1A] mb-1">留白，是台東最美的行程</h2>
              <p className="text-[15px] text-[#6E6A63] mb-3 leading-relaxed">來台東就是要慢活。今天不用急著塞滿景點，去海邊聽聽海浪、找間順眼的咖啡店，享受沒有計畫的自在吧。</p>
              {nearestDateWithEvents && nearestDateWithEvents !== actualActiveDate ? (
                <div className="mt-3 space-y-2">
                  <button
                    onClick={() => setActiveDate(nearestDateWithEvents)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-medium text-[#FAF8F4] bg-[#B85035] hover:bg-[#9e422b] px-4 py-2 rounded-[2px] transition-colors"
                  >
                    <Calendar size={14} />定位到最近有活動的日期
                  </button>
                  <button
                    disabled
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-xs font-medium text-[#6E6A63] bg-[#FAF8F4] border border-[rgba(30,29,26,0.12)] px-4 py-2 rounded-[2px] cursor-not-allowed opacity-70"
                  >
                    台東500碗上架中
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  <p className="text-[#6E6A63] text-sm">可以從其他天把行程移過來，或回首頁探索。</p>
                  <button
                    disabled
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-xs font-medium text-[#6E6A63] bg-[#FAF8F4] border border-[rgba(30,29,26,0.12)] px-4 py-2 rounded-[2px] cursor-not-allowed opacity-70"
                  >
                    台東500碗上架中
                  </button>
                </div>
              )}
            </div>
          ) : (
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable droppableId="itinerary-list">
                {(provided) => (
                  <div {...provided.droppableProps} ref={provided.innerRef} className="flex flex-col gap-4">
                    {currentDayEvents.map((event, index) => (
                      <Fragment key={event.id}>
                      <Draggable draggableId={event.id} index={index} isDragDisabled={isFixedEvent(event)}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            onClick={() => { setSelectedEventId(event.id); setDetailEvent(event); }}
                            className={[
                              'planned-event-card rounded-2xl p-5 border shadow-sm relative group flex gap-4 transition-colors cursor-pointer',
                              index % 2 === 0 ? 'bg-white' : 'bg-slate-50',
                              snapshot.isDragging ? 'border-blue-500 shadow-xl scale-[1.02] z-50'
                                : selectedEventId === event.id ? 'border-blue-500 ring-2 ring-blue-300'
                                : overlapSet.has(event.id) ? 'border-rose-300'
                                : 'border-gray-100',
                            ].join(' ')}
                          >
                            {isFixedEvent(event) ? (
                              <div className="flex items-center justify-center text-gray-200 shrink-0 cursor-not-allowed" title="固定場次，時間不可移動">
                                <Lock size={18} />
                              </div>
                            ) : (
                              <div {...provided.dragHandleProps} className="flex items-center justify-center text-gray-300 hover:text-blue-500 transition-colors cursor-grab active:cursor-grabbing">
                                <GripVertical size={20} />
                              </div>
                            )}
                            <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold text-sm flex-shrink-0 mt-1">
                              {index + 1}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h3 className="font-bold text-gray-800 text-base mb-1 pr-6 leading-tight truncate">{event.title}</h3>
                              {/* 硬排警告 tag — 不影響 DnD 佈局，inline-block 流式排列 */}
                              {getIsHardScheduled(event) && (
                                <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-700 text-xs font-medium border border-amber-200 w-fit">
                                  <span className="text-amber-500 text-[11px]">⚠️</span>
                                  <span>今日無場次，請確認日期</span>
                                </div>
                              )}
                              {/* Task 3：嚴格對齊 assigned_date */}
                              <div className="flex items-center text-blue-500 text-xs gap-1 mb-1 font-medium">
                                <Calendar size={12} />
                                {formatAssignedDate(event.assigned_date, sortedDates)}
                              </div>
                              {/* 時間顯示：展覽「我打算幾點去？」/ 固定活動 HH:MM – HH:MM */}
                              {isExhibition(event) ? (
                                <div
                                  className="flex items-center gap-2 bg-violet-50 border border-violet-100 rounded-lg px-2.5 py-1.5 mb-1 w-fit"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <Clock size={11} className="text-violet-500 shrink-0" />
                                  <span className="text-[11px] text-violet-600 font-medium whitespace-nowrap">我打算幾點去？</span>
                                  <select
                                    id="tour-exhibition-time-select"
                                    value={event.visit_time ?? ''}
                                    onChange={e => updateVisitTime(event.id, e.target.value)}
                                    className="text-[11px] font-bold text-violet-700 bg-white border border-violet-200 rounded px-1.5 py-0.5 outline-none focus:border-violet-400 cursor-pointer"
                                  >
                                    <option value="">選擇時間</option>
                                    {EXHIBITION_TIME_OPTIONS.map(t => (
                                      <option key={t} value={t}>{t}</option>
                                    ))}
                                  </select>
                                </div>
                              ) : (() => {
                                const startHHMM = getStartHHMM(event);
                                if (!startHHMM) return null;
                                const endHHMM = minToHHMM(hhmmToMin(startHHMM) + (event.stay_duration ?? 60));
                                return (
                                  <div className="flex items-center gap-1.5 text-[11px] text-teal-600 font-mono mb-1">
                                    <Clock size={11} className="shrink-0 text-teal-500" />
                                    <span>{startHHMM} – {endHHMM}</span>
                                    <span className="text-gray-300 font-sans ml-0.5">（{event.stay_duration ?? 60} 分鐘）</span>
                                  </div>
                                );
                              })()}
                              {/* 時間重疊警告 */}
                              {overlapSet.has(event.id) && (
                                <div className="mb-2 flex items-center gap-1.5 px-2 py-1 bg-rose-50 text-rose-600 text-xs font-semibold rounded-md border border-rose-100">
                                  <AlertTriangle size={12} className="shrink-0" />
                                  <span>⚠️ 此活動與今日其他行程時間重疊</span>
                                </div>
                              )}
                              {/* Feature 1：展覽完整展期區間（與單次活動明確區分） */}
                              {isExhibition(event) && event.end_date && (
                                <div className="flex items-center text-violet-400 text-[11px] gap-1 mb-1">
                                  <span className="font-bold tracking-wide">展期</span>
                                  <span>{formatExhibitionRange(event.start_time, event.end_date)}</span>
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-3 mt-2">
                                <div className="flex items-center text-blue-600 font-medium text-xs gap-1">
                                  <MapPin size={12} />
                                  <span className="truncate max-w-[100px] sm:max-w-[150px]">{event.venue_name}</span>
                                </div>
                                {event.ticket_url?.startsWith('http') && (
                                  <a href={event.ticket_url} target="_blank" rel="noopener noreferrer"
                                     onClick={(e) => e.stopPropagation()}
                                     className="inline-flex items-center gap-1 text-[10px] font-medium text-violet-700 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded hover:bg-violet-100 transition-colors">
                                    <Ticket size={10} className="opacity-70 shrink-0" /> 票務資訊
                                  </a>
                                )}
                                {!isFixedEvent(event) ? (
                                  <select
                                    value={actualActiveDate}
                                    onChange={(e) => handleDateChange(event, e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-[10px] font-bold text-gray-500 bg-gray-50 border border-gray-200 rounded px-1.5 py-0.5 outline-none hover:bg-gray-100 cursor-pointer ml-auto"
                                  >
                                    {sortedDates.map((d, i) => (
                                      <option key={d} value={d}>移至 {formatTabLabel(d, i)}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 text-[10px] text-slate-400 bg-slate-50 border border-slate-100 px-2 py-0.5 rounded ml-auto"
                                  >
                                    <Lock size={9} className="shrink-0 opacity-50" />
                                    <span>日期鎖定</span>
                                  </div>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={(e) => { e.stopPropagation(); removeEvent(event.id); }}
                              className="absolute top-4 right-4 p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        )}
                      </Draggable>
                      {/* 時間衝突警告：出現在當前卡片與下一張卡片之間 */}
                      {conflictSet.has(index) && (() => {
                        const warn = gapWarnings.find(w => w.afterIndex === index)!;
                        return (
                          <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 -mt-2 -mb-2">
                            <AlertTriangle size={14} className="shrink-0 text-red-500 mt-0.5" />
                            <div className="text-xs text-red-700 leading-snug">
                              <span className="font-bold">時間衝突！</span>
                              {' '}前往下一站預計需 {warn.travelMinutes} 分鐘，但時間不足 {warn.conflictMinutes} 分鐘，建議調整行程順序。
                            </div>
                          </div>
                        );
                      })()}
                      </Fragment>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          ))}

          {/* Task 4：待處理活動池（旅程縮短後超出範圍的活動） */}
          {unassignedEvents.length > 0 && (
            <div className="mt-2 pt-4 border-t-2 border-dashed border-amber-200">
              <div className="flex items-center gap-2 mb-2">
                <PackageOpen size={15} className="text-amber-500 shrink-0" />
                <span className="text-xs font-bold text-amber-600">
                  待處理活動（{unassignedEvents.length} 筆）
                </span>
              </div>
              <p className="text-[11px] text-gray-400 mb-3 pl-5">
                以下活動不在旅程日期內，請重新安排或移除
              </p>
              <div className="flex flex-col gap-2">
                {unassignedEvents.map(event => (
                  <div key={event.id} className="bg-amber-50 border border-amber-100 rounded-xl p-4">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h4 className="font-bold text-gray-700 text-sm leading-tight line-clamp-2 flex-1">
                        {event.title}
                      </h4>
                      <button
                        onClick={() => removeEvent(event.id)}
                        className="text-gray-300 hover:text-red-500 transition-colors p-1 shrink-0"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <p className="text-[11px] text-amber-500 mb-2 flex items-center gap-1">
                      <AlertTriangle size={11} />
                      原排於 {event.assigned_date.replace(/-/g, '/')}，超出旅程範圍
                    </p>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) updateEventDate(event.id, e.target.value);
                      }}
                      className="w-full text-xs text-gray-600 bg-white border border-amber-200 rounded-lg px-3 py-1.5 outline-none focus:border-amber-400 cursor-pointer"
                    >
                      <option value="" disabled>重新安排到...</option>
                      {sortedDates.map((d, i) => (
                        <option key={d} value={d}>{formatTabLabel(d, i)}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── 桌機專用：生成路線按鈕 ── */}
          {!showMap && currentDayMapEvents.length > 0 && (
            <button
              id="tour-generate-route-btn"
              onClick={handleGenerateMap}
              className="hidden lg:flex items-center justify-center gap-2 w-full min-h-[44px] py-3 bg-[#B85035] hover:bg-[#9e422b] text-[#FAF8F4] rounded-[2px] font-medium text-sm transition-colors"
            >
              <MapIcon size={16} />
              時間確認，生成路線圖
            </button>
          )}

          {/* ── 匯出區塊 ── */}
          <div id="tour-itinerary-export" className="rounded-[2px] border border-[rgba(30,29,26,0.10)] bg-[#F2EFE9] p-5 flex flex-col gap-3">
            <div>
              <p className="font-serif font-bold text-[#1E1D1A] text-base">儲存與分享路線</p>
              <p className="text-xs text-[#6E6A63] mt-0.5">匯出日曆或下載刊物風明信片</p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => setShowReport(true)}
                disabled={plannedEvents.length === 0}
                className="hidden md:flex w-full min-h-[44px] items-center justify-center gap-2 px-4 py-3 bg-[#1E1D1A] hover:bg-[#33312b] disabled:bg-[#EAE5DC] disabled:text-[#6E6A63] text-[#FAF8F4] text-sm font-medium rounded-[2px] transition-colors disabled:cursor-not-allowed"
              >
                <FileText size={15} />
                生成活動總覽
              </button>
              <div className="flex flex-row gap-2">
                <button
                  onClick={handleAddToCalendar}
                  disabled={plannedEvents.length === 0}
                  className="flex-1 min-h-[44px] flex items-center justify-center gap-1 px-2 py-2.5 bg-[#FAF8F4] hover:border-[#B85035] hover:text-[#B85035] border border-[rgba(30,29,26,0.20)] disabled:opacity-40 text-[#1E1D1A] text-xs font-medium rounded-[2px] transition-colors disabled:cursor-not-allowed"
                >
                  <CalendarPlus size={13} className="shrink-0" />
                  <span className="truncate">Google 日曆</span>
                </button>
                <button
                  onClick={() => downloadItineraryICS(plannedEvents)}
                  disabled={plannedEvents.length === 0}
                  className="flex-1 min-h-[44px] flex items-center justify-center gap-1 px-2 py-2.5 bg-[#FAF8F4] hover:border-[#B85035] hover:text-[#B85035] border border-[rgba(30,29,26,0.20)] disabled:opacity-40 text-[#1E1D1A] text-xs font-medium rounded-[2px] transition-colors disabled:cursor-not-allowed"
                >
                  <CalendarPlus size={13} className="shrink-0" />
                  <span className="truncate">Apple 日曆</span>
                </button>
              </div>
              <button
                onClick={handleDownloadImage}
                disabled={isCapturing || plannedEvents.length === 0}
                className="w-full min-h-[44px] flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#FAF8F4] hover:border-[#B85035] hover:text-[#B85035] border border-[rgba(30,29,26,0.20)] disabled:opacity-40 text-[#1E1D1A] text-xs font-medium rounded-[2px] transition-colors disabled:cursor-not-allowed"
              >
                {isCapturing
                  ? <><Loader2 size={14} className="animate-spin" />生成中，請稍候...</>
                  : <><Camera size={14} />下載台東回憶明信片</>
                }
              </button>
            </div>
          </div>

          {/* ── 導購區塊（手機：匯出下方；桌機：左欄）── */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50 p-5">
            <p className="text-xs font-bold text-stone-400 uppercase tracking-widest mb-3">台東行前準備</p>
            <div className="flex flex-col gap-3">
              {RESOURCE_CARD_CONFIG.map(card => {
                const link = affiliateLinks.find(l => l.key === card.key);
                const rawUrl = link?.url ?? null;
                const title = link?.label ?? card.title;
                const humor = HUMOR_SUBTITLES[card.key];

                // Klook: use active tab date. Agoda: use full trip range.
                const startTime = `${actualActiveDate}T10:00:00`;
                let href: string | null = null;
                if (card.key === 'accommodation') {
                  const tripCheckIn = sortedDates[0] ?? actualActiveDate;
                  // sortedDates last entry is already the departure day — no +1 needed
                  const tripCheckOut = sortedDates[sortedDates.length - 1] ?? actualActiveDate;
                  href = buildAgodaUrl(tripCheckIn, tripCheckOut);
                  console.log('[行程側欄 Agoda debug]', { UI顯示日期: actualActiveDate, checkIn: tripCheckIn, checkOut: tripCheckOut, 生成連結: href });
                } else if (rawUrl) {
                  const klookType = card.key === 'transport' ? 'car' : 'ticket';
                  href = buildKlookUrl(rawUrl, startTime, undefined, klookType);
                  console.log('[行程側欄 Klook debug]', { 卡片: card.key, UI顯示日期: actualActiveDate, startTime, 生成連結: href });
                }

                if (href) {
                  return (
                    <a key={card.key} href={href} target="_blank" rel="noopener noreferrer"
                       className="group flex flex-row items-center p-3 sm:p-4 bg-white border border-gray-100 rounded-xl hover:shadow-md transition-all duration-200 gap-3 h-full w-full">
                      <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-lg ${card.iconBg}`}>{card.icon}</div>
                      <div className="flex flex-col flex-1 min-w-0">
                        <p className="text-sm sm:text-base font-bold text-gray-800 break-words leading-tight">{title}</p>
                        <p className="text-xs sm:text-sm text-gray-500 mt-0.5 break-words leading-snug">{humor}</p>
                      </div>
                      <ExternalLink size={14} className="flex-shrink-0 ml-2 text-gray-300 group-hover:text-blue-500 transition-colors" />
                    </a>
                  );
                }
                return (
                  <div key={card.key} className="flex flex-row items-center p-3 sm:p-4 bg-white border border-gray-100 rounded-xl opacity-50 cursor-not-allowed gap-3 h-full w-full">
                    <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-lg ${card.iconBg}`}>{card.icon}</div>
                    <div className="flex flex-col flex-1 min-w-0">
                      <p className="text-sm sm:text-base font-bold text-gray-800 break-words leading-tight">{card.title}</p>
                      <p className="text-xs sm:text-sm text-gray-400 mt-0.5 break-words leading-snug">{humor}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Footer：按讚回饋 ── */}
          <div id="tour-bottom-anchor" className="mt-2 flex flex-col gap-4">

            {/* 按讚與留言 */}
            <div className="bg-white rounded-2xl border border-stone-100 p-7 flex flex-col gap-6">

              {/* 標題列 */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h4 className="text-stone-800 font-medium tracking-wide">喜歡行程小助手嗎？</h4>
                  {likeCount > 0 && (
                    <p className="text-xs text-stone-400 mt-1">
                      {likeCount.toLocaleString()} 人喜歡
                    </p>
                  )}
                </div>
                <button
                  onClick={handleLike}
                  disabled={isLiked}
                  className={[
                    'flex items-center gap-1.5 text-sm shrink-0 transition-colors',
                    isLiked
                      ? 'text-rose-400 cursor-default'
                      : 'text-stone-400 hover:text-rose-400',
                  ].join(' ')}
                >
                  <span className="text-base leading-none">{isLiked ? '❤️' : '♡'}</span>
                  <span>{isLiked ? '已喜歡' : '喜歡'}</span>
                </button>
              </div>

              {feedbackSent ? (
                <p className="text-sm text-stone-400 italic">已收到你的建議，感謝回饋。</p>
              ) : (
                <div className="flex flex-col gap-3">
                  <textarea
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                    placeholder="有什麼建議嗎？"
                    className="w-full text-sm p-4 border border-stone-200 bg-stone-50/60 rounded-xl outline-none focus:ring-1 focus:ring-stone-400 resize-none h-24 placeholder:text-stone-300 text-stone-700"
                  />
                  {feedbackError && (
                    <p className="text-xs text-stone-400">送出失敗，請稍後再試。</p>
                  )}
                  <button
                    onClick={handleFeedbackSubmit}
                    disabled={!feedbackText.trim() || isFeedbackLoading}
                    className="self-end flex items-center gap-1.5 text-sm text-stone-400 hover:text-stone-800 underline underline-offset-4 decoration-stone-300 transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:no-underline"
                  >
                    {isFeedbackLoading && <Loader2 size={13} className="animate-spin" />}
                    匿名送出
                  </button>
                </div>
              )}
            </div>

            {/* 活動上架申請 */}
            <div className="bg-white rounded-2xl border border-stone-100 p-7 flex flex-wrap items-end justify-between gap-5">
              <div>
                <h4 className="text-stone-800 font-medium tracking-wide">有活動想在台東曝光？</h4>
                <p className="text-xs text-stone-400 mt-1.5 leading-relaxed">歡迎在地業者、社群主辦方申請上架</p>
              </div>
              <button
                onClick={() => { setShowSubmitModal(true); setSubmitStatus('idle'); }}
                className="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 bg-stone-900 hover:bg-stone-700 active:bg-stone-800 text-white text-sm rounded-full transition-colors"
              >
                申請上架
              </button>
            </div>

          </div>
        </div>

        {/* ── 右欄：地圖（純地圖，不含其他區塊）
            手機：order-1（最頂部）  桌機：order-2（右側，sticky 固定）── */}
        <div id="tour-itinerary-map" className="hidden lg:block order-1 lg:order-2 lg:col-span-2 lg:sticky lg:top-[80px]">
          <div
            ref={mapContainerRef}
            className={`${showMap ? 'h-[60vh]' : 'h-[250px]'} lg:h-[calc(100vh-100px)] rounded-3xl border border-gray-200 overflow-hidden relative shadow-inner transition-[height] duration-500 ease-in-out`}
          >
            {showMap ? (
              <MapComponent
                events={currentDayMapEvents}
                selectedEventId={selectedEventId}
                onLegDurationsChange={setLegDurations}
              />
            ) : (
              <div className="h-full bg-[#f0ede6] flex flex-col items-center justify-center gap-4 p-6 text-center">
                <div className="w-14 h-14 rounded-2xl bg-white shadow-sm flex items-center justify-center">
                  <MapIcon size={28} className="text-slate-400" />
                </div>
                <div>
                  <p className="font-serif font-bold text-[#1E1D1A] text-base mb-1">路線圖尚未生成</p>
                  <p className="lg:hidden text-[#6E6A63] text-sm leading-relaxed mt-1">
                    請先在下方排序活動，完成後點擊生成路線
                  </p>
                  <p className="hidden lg:block text-[#6E6A63] text-sm leading-relaxed mt-1">
                    請在左側調整活動順序與時間後，點擊生成路線
                  </p>
                </div>
                {currentDayMapEvents.length === 0 && (
                  <p className="text-slate-300 text-xs">請先從首頁加入活動至今日行程</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>


      {/* ── 臺東氣息明信片模板（橫式 4x6 吋 + 3mm 出血，off-screen，永遠在 DOM）──────
           • 最外層：1271×871px（含出血），海景底圖鋪滿
           • 內部安全區：1200×800px 置中，所有文字/行程嚴禁超出
           • 全部顏色 rgba() / hex，絕對 html2canvas 安全，零 Tailwind opacity modifier
      ─────────────────────────────────────────────────────────────────────── */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', top: '-9999px', zIndex: -1 }}>

        {/* ── 最外層：出血容器 1271×871，背景圖鋪滿（含出血邊） ── */}
        <div
          ref={postcardRef}
          style={{
            width: '1271px',
            height: '871px',
            position: 'relative',
            overflow: 'hidden',
            flexShrink: 0,
            backgroundImage: "url('/postcard-bg.jpg')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            fontFamily: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* ── 全域漸層遮罩（淡化版）：純 rgba()，html2canvas 安全 ── */}
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            background: 'linear-gradient(to right, rgba(0,0,0,0.50), rgba(0,0,0,0.20), rgba(0,0,0,0.10))',
            pointerEvents: 'none',
          }} />

          {/* ── 安全區：1200×800，所有內容嚴格限制於此 ── */}
          <div style={{
            position: 'relative',
            zIndex: 10,
            width: '1200px',
            height: '800px',
            flexShrink: 0,
            display: 'flex',
            overflow: 'hidden',
          }}>

            {/* ════ 左欄：品牌文案錨定左下角 ════ */}
            <div style={{
              width: '420px',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
              padding: '0 48px 52px 56px',
              borderRight: '1px solid rgba(255,255,255,0.12)',
            }}>
              <div style={{ fontSize: '10px', letterSpacing: '0.45em', color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', marginBottom: '16px' }}>
                CultureRoute · 臺東藝文路徑
              </div>
              <div style={{ fontSize: '64px', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.01em', lineHeight: 0.88, marginBottom: '20px' }}>
                探索<br />臺東
              </div>
              <div style={{ width: '36px', height: '1.5px', backgroundColor: 'rgba(255,255,255,0.50)', marginBottom: '16px' }} />
              <div style={{ fontSize: '17px', fontWeight: 300, color: 'rgba(255,255,255,0.88)', letterSpacing: '0.22em', marginBottom: '28px' }}>
                遇見最好的自己
              </div>
              <div>
                {(tripStartDate || tripEndDate) && (
                  <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.50)', letterSpacing: '0.12em', fontWeight: 300, marginBottom: '8px' }}>
                    {tripStartDate && tripEndDate && tripStartDate !== tripEndDate
                      ? `${tripStartDate.replace(/-/g, '/')}  ─  ${tripEndDate.replace(/-/g, '/')}`
                      : (tripStartDate || tripEndDate).replace(/-/g, '/')}
                  </div>
                )}
                <div className="font-editorial-mono text-[9px] tracking-[0.3em] text-[rgba(255,255,255,0.22)] uppercase">
                  CULTUREROUTE.TW
                </div>
              </div>
            </div>

            {/* ════ 右欄：行程 Timeline（透明，海景貫穿）════ */}
            <div style={{
              flex: 1,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              padding: '52px 52px 48px 48px',
            }}>
              {sortedDates.map((date, dayIndex) => {
                const dayEvents = plannedEvents
                  .filter(e => e.assigned_date === date)
                  .sort((a, b) => getEffectiveSortTime(a).localeCompare(getEffectiveSortTime(b)));
                if (dayEvents.length === 0) return null;
                return (
                  <div key={date} style={{ marginBottom: '24px' }}>
                    {/* Day label + 細橫線 */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
                      <div style={{ fontSize: '9px', letterSpacing: '0.4em', color: 'rgba(255,255,255,0.38)', textTransform: 'uppercase', fontWeight: 600, whiteSpace: 'nowrap' }}>
                        第 {dayIndex + 1} 天　{formatTabLabel(date, dayIndex)}
                      </div>
                      <div style={{ flex: 1, height: '1px', backgroundColor: 'rgba(255,255,255,0.15)' }} />
                    </div>

                    {/* Events：只顯示活動名稱 + 地點 */}
                    {dayEvents.map((event, eIdx) => (
                      <div key={event.id} style={{ display: 'flex' }}>
                        {/* Timeline 軸：空心圓點 + 細連接線 */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginRight: '16px', flexShrink: 0 }}>
                          <div style={{
                            width: '7px', height: '7px', borderRadius: '50%',
                            border: '1.5px solid rgba(255,255,255,0.60)',
                            backgroundColor: 'transparent',
                            marginTop: '4px', flexShrink: 0,
                          }} />
                          {eIdx < dayEvents.length - 1 && (
                            <div style={{ width: '1px', flex: 1, minHeight: '22px', backgroundColor: 'rgba(255,255,255,0.18)', margin: '4px 0' }} />
                          )}
                        </div>

                        {/* 極簡內容：活動名稱 + 地點 */}
                        <div style={{ flex: 1, paddingBottom: eIdx < dayEvents.length - 1 ? '14px' : '0' }}>
                          <div style={{ fontSize: '14px', fontWeight: 700, color: '#ffffff', lineHeight: 1.3, marginBottom: '3px' }}>
                            {event.title}
                          </div>
                          <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.50)', letterSpacing: '0.03em' }}>
                            📍 {event.venue_name}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

          </div>{/* /安全區 1200×800 */}
        </div>{/* /出血容器 1271×871 */}
      </div>

      {/* 導引錨點：固定存在，供 driver.js 定位底部按鈕步驟使用 */}
      <div id="tour-generate-route-anchor" style={{ position: 'relative', height: 0, marginBottom: '80px', pointerEvents: 'none' }} aria-hidden="true" />

      {/* ── 手機底部 Sticky 浮動按鈕（桌機隱藏）────────────────────────────────
          僅在地圖尚未生成 且 當天有活動時顯示。
          點擊後：渲染地圖 + 平滑捲動回頂部讓使用者立刻看到地圖。
      ─────────────────────────────────────────────────────────────────────── */}
      {!showMap && currentDayMapEvents.length > 0 && (
        <div className="hidden md:block lg:hidden fixed bottom-16 md:bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-[#f8f6f0] via-[#f8f6f0]/95 to-transparent pointer-events-none" style={{ paddingTop: '16px', paddingLeft: '16px', paddingRight: '16px', paddingBottom: '16px' }}>
          <button
            id="tour-generate-route-btn"
            onClick={handleGenerateMap}
            className="pointer-events-auto w-full flex items-center justify-center gap-2.5 py-4 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 active:from-indigo-700 active:to-purple-800 text-white rounded-2xl font-bold text-base shadow-xl border border-white/20 transition-all duration-200"
          >
            <MapIcon size={18} />
            時間確認，生成路線圖
          </button>
        </div>
      )}

      {/* ── iOS 明信片長按 overlay ────────────────────────────────────────────
          iOS 不支援 <a download>；html2canvas 生成圖片後將 blob URL 傳到此處，
          讓使用者直接長按 <img> 儲存至相簿，不需另開新分頁。
      ─────────────────────────────────────────────────────────────────── */}
      {postcardPreviewUrl && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-5 gap-4">
          {/* 透明背景層：僅負責點擊關閉，不遮蓋圖片 */}
          <div
            className="absolute inset-0 bg-black/80"
            onClick={handleDismissPostcardPreview}
          />
          {/* 圖片：relative z-10 確保在背景層之上，不掛任何 onClick 以免攔截長按手勢 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={postcardPreviewUrl}
            alt="台東明信片預覽"
            className="relative z-10 max-w-full max-h-[70vh] rounded-2xl shadow-2xl object-contain"
          />
          {/* 說明文字：圖片下方，pointer-events-none 避免干擾 */}
          <p className="relative z-10 text-white text-sm font-bold text-center leading-relaxed pointer-events-none">
            長按圖片即可儲存至相簿 📸
          </p>
          <button
            onClick={handleDismissPostcardPreview}
            className="relative z-10 px-6 py-2.5 bg-white/20 hover:bg-white/30 text-white text-sm font-bold rounded-full transition-colors"
          >
            關閉
          </button>
        </div>
      )}

      {/* ── 活動上架申請 Modal ── */}
      {showSubmitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && submitStatus !== 'loading') {
              setShowSubmitModal(false);
              setSubmitStatus('idle');
            }
          }}
        >
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">🎉 活動上架申請</h3>
                  <p className="text-xs text-gray-400 mt-0.5">我們審核後會儘快聯繫</p>
                </div>
                <button
                  onClick={() => { setShowSubmitModal(false); setSubmitStatus('idle'); }}
                  disabled={submitStatus === 'loading'}
                  className="p-2 rounded-full hover:bg-gray-100 transition-colors disabled:opacity-40"
                >
                  <X size={18} />
                </button>
              </div>

              {submitStatus === 'success' ? (
                <div className="flex flex-col items-center gap-3 py-8">
                  <div className="text-5xl">🎊</div>
                  <p className="text-green-700 font-bold text-base">申請已送出！</p>
                  <p className="text-gray-500 text-sm text-center">感謝您的申請，我們將盡快審核並與您聯繫。</p>
                  <button
                    onClick={() => {
                      setShowSubmitModal(false);
                      setSubmitStatus('idle');
                      setSubmitForm({ name: '', time: '', location: '', description: '', image_url: '', comments: '' });
                    }}
                    className="mt-2 px-6 py-2 bg-gray-800 text-white text-sm rounded-full hover:bg-gray-700 transition-colors"
                  >
                    關閉
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        活動名稱 <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={submitForm.name}
                        onChange={e => setSubmitForm(f => ({ ...f, name: e.target.value }))}
                        placeholder="例：2026 臺東藝穗節"
                        maxLength={100}
                        className="w-full text-sm p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        時間 <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={submitForm.time}
                        onChange={e => setSubmitForm(f => ({ ...f, time: e.target.value }))}
                        placeholder="例：2026/05/10 14:00–17:00"
                        maxLength={200}
                        className="w-full text-sm p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        地點 <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={submitForm.location}
                        onChange={e => setSubmitForm(f => ({ ...f, location: e.target.value }))}
                        placeholder="例：台東縣台東市中正路某段"
                        maxLength={200}
                        className="w-full text-sm p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        活動介紹 <span className="text-red-400">*</span>
                      </label>
                      <textarea
                        value={submitForm.description}
                        onChange={e => setSubmitForm(f => ({ ...f, description: e.target.value }))}
                        placeholder="請簡介活動內容、特色或注意事項..."
                        maxLength={2000}
                        rows={4}
                        className="w-full text-sm p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        圖片連結 <span className="text-gray-300 font-normal">（選填）</span>
                      </label>
                      <input
                        type="url"
                        value={submitForm.image_url}
                        onChange={e => setSubmitForm(f => ({ ...f, image_url: e.target.value }))}
                        placeholder="https://example.com/poster.jpg"
                        maxLength={500}
                        className="w-full text-sm p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        其他建議或合作留言 <span className="text-gray-300 font-normal">（選填）</span>
                      </label>
                      <textarea
                        value={submitForm.comments}
                        onChange={e => setSubmitForm(f => ({ ...f, comments: e.target.value }))}
                        placeholder="有什麼特別想告訴我們的嗎？"
                        maxLength={1000}
                        rows={3}
                        className="w-full text-sm p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                      />
                    </div>
                  </div>

                  {submitStatus === 'error' && (
                    <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-xl px-4 py-2">
                      {submitErrorMsg || '送出失敗，請稍後再試。'}
                    </p>
                  )}

                  <p className="text-[11px] text-gray-400">
                    <span className="text-red-400">*</span> 為必填欄位
                  </p>

                  <div className="flex justify-end gap-3">
                    <button
                      onClick={() => { setShowSubmitModal(false); setSubmitStatus('idle'); }}
                      disabled={submitStatus === 'loading'}
                      className="px-5 py-2 text-sm border border-gray-200 rounded-full text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-40"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleSubmitEvent}
                      disabled={
                        submitStatus === 'loading' ||
                        !submitForm.name.trim() ||
                        !submitForm.time.trim() ||
                        !submitForm.location.trim() ||
                        !submitForm.description.trim()
                      }
                      className="flex items-center gap-2 px-5 py-2 bg-amber-500 text-white text-sm font-bold rounded-full hover:bg-amber-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {submitStatus === 'loading' && <Loader2 size={13} className="animate-spin" />}
                      送出申請
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 手機版底部輕巧固定條：「我的路線（N）」── */}
      <div
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FAF8F4]/95 backdrop-blur-sm border-t border-[rgba(30,29,26,0.12)] px-4 pt-2 flex items-center justify-between gap-3"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        <Link
          href="/"
          className="min-h-[44px] px-3 flex items-center text-xs font-medium text-[#6E6A63] hover:text-[#1E1D1A] border border-[rgba(30,29,26,0.15)] rounded-[2px]"
        >
          回活動目錄
        </Link>
        <button
          type="button"
          onClick={() => setMobileRouteOpen(true)}
          className="flex-1 min-h-[44px] px-4 bg-[#B85035] hover:bg-[#9e422b] text-[#FAF8F4] text-sm font-medium rounded-[2px] flex items-center justify-center gap-2 transition-colors"
        >
          <span>我的路線</span>
          <span className="font-editorial-mono">（{plannedEvents.length}）</span>
        </button>
      </div>

      {/* ── 手機版「我的路線」展開抽屜（調整順序／移除活動）── */}
      {mobileRouteOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-[#1E1D1A]/50" onClick={() => setMobileRouteOpen(false)}>
          <div
            className="absolute inset-x-0 bottom-0 bg-[#FAF8F4] border-t border-[rgba(30,29,26,0.15)] max-h-[82vh] flex flex-col"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(30,29,26,0.10)]">
              <span className="font-serif font-bold text-base text-[#1E1D1A]">
                我的路線（{plannedEvents.length}）
              </span>
              <button
                type="button"
                onClick={() => setMobileRouteOpen(false)}
                className="min-h-[44px] min-w-[44px] px-3 flex items-center justify-center text-sm text-[#1E1D1A] border border-[rgba(30,29,26,0.15)] rounded-[2px]"
              >
                關閉
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-4 space-y-2.5">
              {plannedEvents.length === 0 ? (
                <p className="text-[15px] text-[#6E6A63] text-center py-8">
                  尚未加入任何活動，請先從目錄加入。
                </p>
              ) : (
                plannedEvents.map((ev) => {
                  const dayList = plannedEvents.filter(p => p.assigned_date === ev.assigned_date);
                  const dayIdx = dayList.findIndex(p => p.id === ev.id);
                  return (
                  <div
                    key={ev.id}
                    className="p-3 bg-[#F2EFE9] border border-[rgba(30,29,26,0.10)] rounded-[2px] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-editorial-mono text-[11px] text-[#6E6A63]">
                        {ev.assigned_date.replace(/-/g, '.')}
                      </p>
                      <p className="font-serif font-semibold text-[15px] text-[#1E1D1A] truncate">
                        {ev.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={dayIdx <= 0}
                        onClick={() => reorderEvents(dayIdx, dayIdx - 1, ev.assigned_date)}
                        className="min-h-[44px] min-w-[44px] px-2 text-xs border border-[rgba(30,29,26,0.18)] bg-[#FAF8F4] text-[#1E1D1A] rounded-[2px] disabled:opacity-30"
                        aria-label="上移"
                      >
                        上移
                      </button>
                      <button
                        type="button"
                        disabled={dayIdx < 0 || dayIdx >= dayList.length - 1}
                        onClick={() => reorderEvents(dayIdx, dayIdx + 1, ev.assigned_date)}
                        className="min-h-[44px] min-w-[44px] px-2 text-xs border border-[rgba(30,29,26,0.18)] bg-[#FAF8F4] text-[#1E1D1A] rounded-[2px] disabled:opacity-30"
                        aria-label="下移"
                      >
                        下移
                      </button>
                      <button
                        type="button"
                        onClick={() => removeEvent(ev.id)}
                        className="min-h-[44px] min-w-[44px] px-2 text-xs border border-[#B85035]/40 text-[#B85035] bg-[#FAF8F4] rounded-[2px]"
                        aria-label="移除"
                      >
                        移除
                      </button>
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

    </main>
  );
}
