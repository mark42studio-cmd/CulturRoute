'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, Map } from 'lucide-react';
import { useItineraryStore } from '@/store/useItineraryStore';

export default function BottomNav() {
  const pathname = usePathname();
  const eventCount = useItineraryStore(s => s.plannedEvents.length);

  // /itinerary 頁有專屬的底部「我的路線（N）」固定條，避免雙層底列重疊
  if (pathname === '/itinerary') return null;

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FAF8F4]/95 backdrop-blur-sm border-t border-[rgba(30,29,26,0.10)] flex items-center"
      style={{ height: 'calc(4rem + env(safe-area-inset-bottom))', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <Link
        href="/"
        className={[
          'flex-1 min-h-[44px] h-16 flex flex-col items-center justify-center gap-0.5 transition-colors',
          pathname === '/' ? 'text-[#B85035]' : 'text-[#6E6A63] active:text-[#1E1D1A]',
        ].join(' ')}
      >
        <Compass size={20} strokeWidth={pathname === '/' ? 2.2 : 1.75} />
        <span className="text-[11px] font-medium tracking-wide">探索目錄</span>
      </Link>

      <Link
        href="/itinerary"
        id="tour-bottom-nav-route"
        className={[
          'flex-1 min-h-[44px] h-16 flex flex-col items-center justify-center gap-0.5 transition-colors',
          pathname === '/itinerary' ? 'text-[#B85035]' : 'text-[#6E6A63] active:text-[#1E1D1A]',
        ].join(' ')}
      >
        <span className="relative inline-flex items-center gap-1">
          <Map size={20} strokeWidth={1.75} />
          {eventCount > 0 && (
            <span className="font-editorial-mono text-[11px] font-bold text-[#B85035]">
              ({eventCount})
            </span>
          )}
        </span>
        <span className="text-[11px] font-medium tracking-wide">我的路線</span>
      </Link>
    </nav>
  );
}
