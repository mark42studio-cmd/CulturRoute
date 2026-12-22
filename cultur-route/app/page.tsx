import Link from 'next/link';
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
    // 若起迄矛盾（結束早於開始），保留並交由前端標記「日期待確認」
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
      <div className="min-h-screen bg-[#FAF8F4] px-6 py-16 text-[#B85035] font-sans text-[15px]">
        活動資料暫時無法載入（錯誤代碼：{error.code || '連線異常'}）
      </div>
    );
  }

  const upcomingEvents = dedupeEvents(filterUpcoming(events ?? []));

  return (
    <main className="w-full min-h-screen max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-8 pb-24 md:pb-16 bg-[#FAF8F4] text-[#1E1D1A] overflow-x-hidden">
      {/* ── 刊頭：緊湊左對齊刊頭 + 桌機右側我的路線連結（手機由 BottomNav 提供） ── */}
      <header id="tour-home-header" className="mb-4 pb-3 border-b border-[rgba(30,29,26,0.10)] flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-editorial-mono text-[10px] tracking-[0.22em] text-[#6E6A63] uppercase mb-1">
            CULTUREROUTE.TW · TAITUNG
          </p>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h1 className="font-serif font-bold text-2xl sm:text-3xl text-[#1E1D1A] tracking-wide break-words">
              你若來台東
            </h1>
            <p className="text-sm text-[#6E6A63]">
              探索此時此地的文化路徑
            </p>
          </div>
        </div>
        <Link
          href="/itinerary"
          className="hidden md:inline-flex min-h-[44px] items-center shrink-0 text-sm font-medium text-[#1E1D1A] hover:text-[#B85035] border-b border-[rgba(30,29,26,0.25)] hover:border-[#B85035] pb-1 transition-colors"
        >
          我的路線 →
        </Link>
      </header>

      <EventBrowser initialEvents={upcomingEvents} />

      {/* ── 刊尾：投件／報修與版權 ── */}
      <footer className="mt-14 pt-8 border-t border-[rgba(30,29,26,0.10)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div id="tour-action-buttons" className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <SubmitEventModal />
          <ReportIssueModal />
        </div>
        <p className="font-editorial-mono text-[11px] tracking-[0.2em] text-[#6E6A63] uppercase">
          CULTUREROUTE.TW
        </p>
      </footer>
    </main>
  );
}
