import { createClient } from '@supabase/supabase-js';
import EventBrowser from '@/components/EventBrowser';
import ReportIssueModal from '@/components/ReportIssueModal';
import { EditorialInterlude, SiteMasthead } from '@/components/SiteMasthead';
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
        <div className="cr-container" style={{ paddingTop: 64, color: '#C84B31' }}>
          活動資料暫時無法載入（錯誤代碼：{error.code || '連線異常'}）
        </div>
      </div>
    );
  }

  const { upcoming, archived } = splitUpcomingAndArchived(dedupeEvents(events ?? []));

  return (
    <main className="cr-page">
      <div className="cr-container">
        <SiteMasthead asHeading />

        <EventBrowser initialEvents={upcoming} archivedEvents={archived} />

        {/* ── 雙週報刊尾 ── */}
        <footer
          style={{
            marginTop: 48,
            paddingTop: 28,
            borderTop: '2px solid #161614',
          }}
        >
          <EditorialInterlude lead="沒看到你的活動？不限官方或民間主辦，歡迎免費刊登至下一期雙週報。" />
          <div
            id="tour-action-buttons"
            style={{
              marginTop: 20,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <ReportIssueModal />
            <span style={{ fontSize: 12, color: '#5A5852', letterSpacing: '0.08em' }}>
              你若來台東 · 臺東藝文佈告欄
            </span>
          </div>
        </footer>
      </div>
    </main>
  );
}
