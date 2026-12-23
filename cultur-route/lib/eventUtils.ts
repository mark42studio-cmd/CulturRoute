import type { Event } from '@/types';

/** Taipei-timezone YYYY-MM-DD from any ISO string */
export const dateOnlyTaipei = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
};

/** Format YYYY-MM-DD as "5月20日" */
export const formatDateZH = (yyyymmdd: string): string => {
  const [y, m, d] = yyyymmdd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('zh-TW', {
    month: 'long', day: 'numeric',
  });
};

/** Format YYYY-MM-DD as "2026.12.21" for editorial mono display */
export const formatDateMono = (yyyymmdd: string): string =>
  yyyymmdd ? yyyymmdd.replace(/-/g, '.') : '';

/**
 * 過濾無效或低畫質圖片網址：
 * - Facebook 頁面連結（非 fbcdn.net）
 * - .aspx / .php / .html 網頁連結（避免 /_next/image 回傳 400）
 * - tour.taitung.gov.tw 非圖檔頁面
 * - encrypted-tbn0.gstatic.com 低畫質縮圖
 */
export const isValidPosterUrl = (rawUrl?: string | null): boolean => {
  if (!rawUrl) return false;
  const url = rawUrl.trim();
  if (!url.startsWith('http')) return false;
  const lower = url.toLowerCase();
  if (/facebook\.com\/(photo|photos|permalink\.php|story)/.test(lower)) return false;
  if (lower.includes('facebook.com') && !lower.includes('fbcdn.net')) return false;
  if (lower.includes('encrypted-tbn') && lower.includes('gstatic.com')) return false;
  if (/\.(aspx|php|html?|jsp)(\?|$)/i.test(lower)) return false;
  if (lower.includes('tour.taitung.gov.tw/zh-tw/')) return false;
  return true;
};

export interface EventDateStatus {
  isInvalid: boolean;
  isLongSpan: boolean;
  isWarning: boolean;
  startDate: string;
  endDate: string;
  isOngoingToday: boolean;
  isWithinTrip: boolean;
  label: string | null;
}

function diffDays(startStr: string, endStr: string): number {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  if (!sy || !ey) return 0;
  return Math.round((new Date(ey, em - 1, ed).getTime() - new Date(sy, sm - 1, sd).getTime()) / 86_400_000);
}

/**
 * 統一計算活動日期合法性與停留期間狀態：
 * - 若起始日無效或結束日早於起始日，標示「日期待確認」。
 * - 若展期超過 180 天（如跨整年異常資料），標示「展期較長，請以官網為準」避免誤導。
 */
export const getEventDateStatus = (
  event: Event,
  todayStr: string,
  tripStart?: string,
  tripEnd?: string,
): EventDateStatus => {
  const eStart = dateOnlyTaipei(event.start_time);
  const rawEnd = event.end_date ?? (event.end_time ? dateOnlyTaipei(event.end_time) : eStart);
  const eEnd = rawEnd || eStart;

  if (!eStart || !eEnd || eEnd < eStart) {
    return {
      isInvalid: true,
      isLongSpan: false,
      isWarning: true,
      startDate: eStart,
      endDate: eEnd,
      isOngoingToday: false,
      isWithinTrip: false,
      label: '日期待確認',
    };
  }

  const isLongSpan = diffDays(eStart, eEnd) > 180;
  const isWithinTrip = Boolean(tripStart && tripEnd && eStart <= tripEnd && eEnd >= tripStart);
  const isOngoingToday = todayStr >= eStart && todayStr <= eEnd;

  let label: string | null = null;
  if (isLongSpan) {
    label = '展期較長，請以官網為準';
  } else if (tripStart && tripEnd) {
    label = isWithinTrip ? '期間內' : null;
  } else if (isOngoingToday) {
    label = '進行中';
  }

  return {
    isInvalid: false,
    isLongSpan,
    isWarning: isLongSpan,
    startDate: eStart,
    endDate: eEnd,
    isOngoingToday,
    isWithinTrip,
    label,
  };
};

/** 標題正規化去重（與後端一致：臺→台、去除標點空白） */
export const normalizeEventTitle = (title: string): string =>
  title
    .normalize('NFKC')
    .replace(/臺/g, '台')
    .replace(/[^\u4e00-\u9fff\w]/g, '')
    .replace(/_/g, '')
    .toLowerCase();

function scoreEventCompleteness(ev: Event): number {
  const ds = getEventDateStatus(ev, '2026-01-01');
  return (
    (isValidPosterUrl(ev.image_captured) ? 4 : 0) +
    (!ds.isInvalid ? 3 : 0) +
    (ev.region ? 2 : 0) +
    (typeof ev.latitude === 'number' ? 1 : 0) +
    ((ev.long_description || ev.description) ? 1 : 0)
  );
}

/**
 * 同起訖日、且其中一筆只是「《展名》＋英文副標」、另一筆標題也含該展名時視為同一檔。
 * 例：「臺東，組隊中 TTDC CALLING」與「展開你在臺東的設計冒險！《臺東，組隊中》全新開展」。
 * 條件刻意保守：同一系列的不同場次（另有中文副標）不會被合併。
 */
function isSameNamedExhibition(a: Event, b: Event): boolean {
  if (dateOnlyTaipei(a.start_time) !== dateOnlyTaipei(b.start_time)) return false;
  const endOf = (e: Event) => e.end_date ?? (e.end_time ? dateOnlyTaipei(e.end_time) : '');
  if (!endOf(a) || endOf(a) !== endOf(b)) return false;

  const coversName = (quoted: Event, plain: Event) =>
    Array.from(quoted.title.matchAll(/《([^》]+)》/g)).some(([, name]) => {
      const core = normalizeEventTitle(name);
      const other = normalizeEventTitle(plain.title);
      return core.length >= 4 && other.includes(core) && !/[\u4e00-\u9fff]/.test(other.replace(core, ''));
    });

  return coversName(a, b) || coversName(b, a);
}

/** 前端防呆去重：同日或展覽子字串重複時，保留資訊較完整者 */
export const dedupeEvents = (events: Event[]): Event[] => {
  const kept: Event[] = [];
  for (const ev of events) {
    const day = dateOnlyTaipei(ev.start_time);
    const norm = normalizeEventTitle(ev.title);
    const dupIdx = kept.findIndex((prev) => {
      const prevNorm = normalizeEventTitle(prev.title);
      const prevDay = dateOnlyTaipei(prev.start_time);
      if (prevDay === day && prevNorm === norm) return true;
      // 同一展覽的「開展活動」vs「巡展」等長標題子字串重複
      if (Math.min(norm.length, prevNorm.length) >= 10 && (norm.includes(prevNorm) || prevNorm.includes(norm))) {
        return true;
      }
      return isSameNamedExhibition(ev, prev);
    });

    if (dupIdx === -1) {
      kept.push(ev);
    } else if (scoreEventCompleteness(ev) > scoreEventCompleteness(kept[dupIdx])) {
      kept[dupIdx] = ev;
    }
  }
  return kept;
};

/**
 * Returns true for events with a concrete, non-midnight start time
 * and a duration under 24 h — i.e., a real session (演出/講座/工作坊).
 */
export const isSingleDayEvent = (event: Event): boolean => {
  if (event.time_type === '單日活動') return true;

  if (!event.start_time || !event.end_time) return false;
  const startMs = new Date(event.start_time).getTime();
  const endMs = new Date(event.end_time).getTime();
  if (isNaN(startMs) || isNaN(endMs) || endMs < startMs) return false;

  const startHHMM = new Date(event.start_time).toLocaleTimeString('sv-SE', {
    timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit',
  });
  return startHHMM !== '00:00' && (endMs - startMs) < 86_400_000;
};

/**
 * If the event is a single-day session whose actual date falls outside
 * [tripStart, tripEnd], returns the event's YYYY-MM-DD date string.
 */
export const getDateMismatch = (
  event: Event,
  tripStart: string,
  tripEnd: string,
): string | null => {
  if (!isSingleDayEvent(event)) return null;
  if (!tripStart || !tripEnd) return null;
  const eventDate = dateOnlyTaipei(event.start_time);
  if (!eventDate) return null;
  if (eventDate >= tripStart && eventDate <= tripEnd) return null;
  return eventDate;
};

const CREATOR_STORY_TAG = '[這次是誰在做？]';
const COMMUNITY_NOTE_TAG = '[給臺東同好的一句話／開放連結]';
const CONTACT_EMAIL_TAG = '[聯絡信箱]';
const OTHER_COMMENTS_TAG = '[其他建議]';

/**
 * 將共創供稿欄位、聯絡信箱與備註整理為可讀且可解析的字串，寫入 submissions.comments，
 * 避免未建立新資料表欄位時觸發 Supabase schema cache 錯誤。
 */
export function formatSubmissionComments({
  creatorStory,
  communityNote,
  contactEmail,
  comments,
}: {
  creatorStory?: string;
  communityNote?: string;
  contactEmail?: string;
  comments?: string;
}): string | null {
  const story = creatorStory?.trim() ?? '';
  const note = communityNote?.trim() ?? '';
  const email = contactEmail?.trim() ?? '';
  const extra = comments?.trim() ?? '';
  if (!story && !note && !email) return extra || null;

  const sections: string[] = [];
  if (story) sections.push(`${CREATOR_STORY_TAG}\n${story}`);
  if (note) sections.push(`${COMMUNITY_NOTE_TAG}\n${note}`);
  if (email) sections.push(`${CONTACT_EMAIL_TAG}\n${email}`);
  if (extra) sections.push(`${OTHER_COMMENTS_TAG}\n${extra}`);
  return sections.join('\n\n');
}

/** 從 submissions.comments 解析共創供稿欄位與聯絡信箱 */
export function parseSubmissionComments(raw?: string | null): {
  creatorStory: string | null;
  communityNote: string | null;
  contactEmail: string | null;
  comments: string | null;
} {
  if (!raw?.trim()) {
    return { creatorStory: null, communityNote: null, contactEmail: null, comments: null };
  }
  const hasMarkers =
    raw.includes(CREATOR_STORY_TAG) ||
    raw.includes(COMMUNITY_NOTE_TAG) ||
    raw.includes(CONTACT_EMAIL_TAG) ||
    raw.includes(OTHER_COMMENTS_TAG);
  if (!hasMarkers) {
    return { creatorStory: null, communityNote: null, contactEmail: null, comments: raw.trim() };
  }

  const allTags = [CREATOR_STORY_TAG, COMMUNITY_NOTE_TAG, CONTACT_EMAIL_TAG, OTHER_COMMENTS_TAG];
  const extract = (tag: string) => {
    const idx = raw.indexOf(tag);
    if (idx === -1) return null;
    const after = raw.slice(idx + tag.length).replace(/^\r?\n/, '');
    const nextIdx = allTags
      .filter(t => t !== tag)
      .map(t => after.indexOf(t))
      .filter(i => i !== -1)
      .sort((a, b) => a - b)[0];
    const body = (nextIdx !== undefined ? after.slice(0, nextIdx) : after).trim();
    return body || null;
  };

  return {
    creatorStory: extract(CREATOR_STORY_TAG),
    communityNote: extract(COMMUNITY_NOTE_TAG),
    contactEmail: extract(CONTACT_EMAIL_TAG),
    comments: extract(OTHER_COMMENTS_TAG),
  };
}

/** 地區只寫「臺東」等於沒有資訊，不顯示 */
export function displayRegion(region?: string | null): string {
  const r = region?.trim() ?? '';
  return /^[臺台]東(縣)?$/.test(r) ? '' : r;
}

/** 類型顯示：略過籠統的「藝文活動／其他」，改由標籤推斷；推不出來就不顯示 */
export function displayKind(event: Pick<Event, 'category' | 'vibe_tags'>): string {
  const category = event.category?.trim() ?? '';
  if (category && category !== '藝文活動' && category !== '其他') return category;
  return ['展覽', '講座', '工作坊'].find(k => event.vibe_tags?.some(t => t.includes(k))) ?? '';
}

/** 目錄摘要只取第一句（過長再截短），不改寫原文 */
export function firstSentence(text: string, max = 60): string {
  const line = text.trim().split('\n')[0] ?? '';
  const sentence = line.match(/^.*?[。！？!?]/)?.[0] ?? line;
  return sentence.length > max ? `${sentence.slice(0, max)}…` : sentence;
}
