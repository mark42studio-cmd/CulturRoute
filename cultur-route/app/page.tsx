import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import EventBrowser from '@/components/EventBrowser';
import ReportIssueModal from '@/components/ReportIssueModal';
// import SubmitEventModal from '@/components/SubmitEventModal';
import { dateOnlyTaipei, dedupeEvents } from '@/lib/eventUtils';
import type { Event } from '@/types';

export const revalidate = 60;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!);

function splitUpcomingAndArchived(events: Event[]): {
  upcoming: Event[];
  archived: Event[];
} {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  const upcoming: Event[] = [];
  const archived: Event[] = [];

  for (const event of events) {
    const eStart = dateOnlyTaipei(event.start_time);
    const effectiveEnd =
      event.end_date ??
      (event.end_time ? dateOnlyTaipei(event.end_time) : null) ??
      eStart;

    if (!effectiveEnd) {
      upcoming.push(event);
    } else if (eStart && effectiveEnd < eStart) {
      if (eStart >= today) upcoming.push(event);
      else archived.push(event);
    } else if (effectiveEnd >= today) {
      upcoming.push(event);
    } else {
      archived.push(event);
    }
  }

  // 存檔活動依結束時間由近到遠排列，方便回顧近期剛落幕的活動
  archived.sort((a, b) => {
    const aKey = a.end_date || dateOnlyTaipei(a.end_time || a.start_time);
    const bKey = b.end_date || dateOnlyTaipei(b.end_time || b.start_time);
    return bKey.localeCompare(aKey);
  });

  return { upcoming, archived };
}

export default async function Home() {
  const { data: events, error } = await supabase
    .from('events')
    .select('id, title, description, long_description, start_time, end_time, end_date, opening_hours, venue_name, address, latitude, longitude, category, time_type, vibe_tags, target_audience, weather_resilience, is_free, image_captured, ticket_url, source_url, affiliate_links, region')
    .eq('is_published', true)
    .order('start_time', { ascending: true });

  if (error) {
    console.error('[Supabase Query] events 資料獲取失敗:', {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint,
    });
    return (
      <div className="cr-page">
        <div className="cr-container" style={{ paddingTop: 64, color: '#B85035' }}>
          活動資料暫時無法載入（錯誤代碼：{error.code || '連線異常'}）
        </div>
      </div>
    );
  }

  const { upcoming, archived } = splitUpcomingAndArchived(dedupeEvents(events ?? []));

  return (
    <main className="cr-page">
      <div className="cr-container">
        {/* ── 頂部刊頭導覽列（左 CultureRoute 臺東藝文／右 探索活動 + ＋ 免費投稿活動） ── */}
        <nav className="cr-nav">
          <span style={{ fontWeight: 500, color: '#1E1D1A', letterSpacing: '0.06em' }}>
            CultureRoute 臺東藝文
          </span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 18, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <a
              href="#tour-event-grid"
              className="hidden sm:inline-flex"
              style={{
                color: '#1E1D1A',
                borderBottom: '1px solid rgba(0, 0, 0, 0.25)',
                paddingBottom: 2,
                minHeight: 44,
                alignItems: 'center',
              }}
            >
              探索活動
            </a>
            <Link
              href="/submit-event"
              style={{
                color: '#B85035',
                borderBottom: '1px solid #B85035',
                paddingBottom: 2,
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
                fontWeight: 500,
                whiteSpace: 'nowrap',
              }}
            >
              ＋ 免費投稿活動
            </Link>
          </div>
        </nav>

        {/* ── Hero 刊頭 ── */}
        <header id="tour-home-header" className="cr-hero">
          <p
            className="font-editorial-mono"
            style={{ fontSize: 12, letterSpacing: '0.2em', color: '#6E6A63', margin: 0 }}
          >
            TAITUNG CULTURAL GUIDE
          </p>
          <h1 className="cr-hero-title">你若來台東</h1>
          <p style={{ fontSize: 15, color: '#6E6A63', marginTop: 14, lineHeight: 1.8 }}>
            探索此時此地的文化路徑
          </p>
          <p
            style={{
              fontSize: 14,
              color: '#6E6A63',
              marginTop: 12,
              lineHeight: 1.9,
              maxWidth: 620,
              paddingLeft: 14,
              borderLeft: '2px solid rgba(0, 0, 0, 0.14)',
            }}
          >
            這裡不只是一張活動時間表——我們為臺東在地創作者、獨立空間與藝文同好整理並留存每一場發生，讓正在進行與曾經走過的文化現場，都能被好好記錄、看見與連結。
          </p>
          <p style={{ fontSize: 14, color: '#6E6A63', marginTop: 14, lineHeight: 1.8 }}>
            在臺東辦演出、展覽、講座或工作坊？{' '}
            <Link
              href="/submit-event"
              style={{
                color: '#B85035',
                borderBottom: '1px solid #B85035',
                paddingBottom: 2,
                fontWeight: 500,
                whiteSpace: 'nowrap',
              }}
            >
              免費投稿你的活動 →
            </Link>
          </p>
        </header>

        <EventBrowser initialEvents={upcoming} archivedEvents={archived} />

        {/* ── 刊尾 ── */}
        <footer
          style={{
            marginTop: 56,
            paddingTop: 28,
            borderTop: '1px solid rgba(0, 0, 0, 0.08)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div id="tour-action-buttons" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 20px' }}>
            <Link
              href="/submit-event"
              style={{
                color: '#B85035',
                borderBottom: '1px solid #B85035',
                paddingBottom: 2,
                fontSize: 13,
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              沒看到你的活動？不限官方主辦，2 分鐘免費上架 →
            </Link>
            <ReportIssueModal />
          </div>
          <span
            className="font-editorial-mono"
            style={{ fontSize: 11, letterSpacing: '0.2em', color: '#6E6A63' }}
          >
            CULTUREROUTE.TW
          </span>
        </footer>
      </div>
    </main>
  );
}
