import { createClient } from '@supabase/supabase-js';
import EventBrowser from '@/components/EventBrowser';
import ReportIssueModal from '@/components/ReportIssueModal';
import SubmitEventModal from '@/components/SubmitEventModal';
import { dateOnlyTaipei, dedupeEvents } from '@/lib/eventUtils';
import type { Event } from '@/types';

export const revalidate = 60;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!);

function filterUpcoming(events: Event[]): Event[] {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  return events.filter(event => {
    const eStart = dateOnlyTaipei(event.start_time);
    const effectiveEnd =
      event.end_date ??
      (event.end_time ? dateOnlyTaipei(event.end_time) : null) ??
      eStart;
    if (!effectiveEnd) return true;
    if (eStart && effectiveEnd < eStart) return eStart >= today;
    return effectiveEnd >= today;
  });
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

  const upcomingEvents = dedupeEvents(filterUpcoming(events ?? []));

  return (
    <main className="cr-page">
      <div className="cr-container">
        {/* ── 頂部刊頭導覽列（左 CultureRoute 臺東藝文／右 探索活動 + 免費上架活動） ── */}
        <nav className="cr-nav">
          <span style={{ fontWeight: 500, color: '#1E1D1A', letterSpacing: '0.06em' }}>
            CultureRoute 臺東藝文
          </span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 20 }}>
            <a
              href="#tour-event-grid"
              style={{
                color: '#1E1D1A',
                borderBottom: '1px solid rgba(0, 0, 0, 0.25)',
                paddingBottom: 2,
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              探索活動
            </a>
            <SubmitEventModal triggerLabel="免費上架活動" accentTrigger />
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
        </header>

        <EventBrowser initialEvents={upcomingEvents} />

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
            <span style={{ fontSize: 13, color: '#6E6A63' }}>
              歡迎臺東藝文空間、獨立策展人與主辦方免費登錄活動：
            </span>
            <SubmitEventModal triggerLabel="免費上架活動 →" accentTrigger />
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
