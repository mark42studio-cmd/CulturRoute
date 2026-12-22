'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { X, MapPin, ExternalLink } from 'lucide-react';
import AddItineraryButton from '@/components/AddItineraryButton';
import { TypographicPoster } from '@/components/EventCard';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { isValidPosterUrl, getEventDateStatus, formatDateMono } from '@/lib/eventUtils';
import type { Event } from '@/types';

const EventMapWrapper = dynamic(
  () => import('@/components/EventMapWrapper'),
  {
    ssr: false,
    loading: () => (
      <div className="h-full bg-[#F2EFE9] flex items-center justify-center text-[#6E6A63] text-sm">
        地圖載入中…
      </div>
    ),
  }
);

interface Props {
  event: Event | null;
  onClose: () => void;
}

export default function EventDetailModal({ event, onClose }: Props) {
  const [imgError, setImgError] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 767px)');

  useEffect(() => { setImgError(false); }, [event?.id]);

  useEffect(() => {
    if (event && isMobile) {
      const raf = requestAnimationFrame(() => setIsSheetOpen(true));
      return () => cancelAnimationFrame(raf);
    } else {
      setIsSheetOpen(false);
    }
  }, [event, isMobile]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  useEffect(() => {
    if (event) {
      document.body.style.overflow = 'hidden';
    }
    return () => { document.body.style.overflow = ''; };
  }, [event]);

  if (!event) return null;

  const rawImageUrl = event.image_captured || event.engagement_metrics?.image_captured;
  const isSafeUrl = isValidPosterUrl(rawImageUrl);
  const imageUrl = isSafeUrl && rawImageUrl ? encodeURI(rawImageUrl) : null;
  const showImage = Boolean(imageUrl && !imgError);
  const hasMap = typeof event.latitude === 'number' && typeof event.longitude === 'number';
  const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  const dateStatus = getEventDateStatus(event, todayStr);

  const dateLine = dateStatus.isInvalid
    ? '日期待確認'
    : dateStatus.endDate && dateStatus.endDate !== dateStatus.startDate
      ? `${formatDateMono(dateStatus.startDate)} — ${formatDateMono(dateStatus.endDate)}`
      : formatDateMono(dateStatus.startDate);

  const handleMobileClose = () => {
    setIsSheetOpen(false);
    setTimeout(onClose, 250);
  };

  const innerContent = (
    <div className="bg-[#FAF8F4] text-[#1E1D1A]">
      {/* 海報區：原比例完整呈現，不裁切 */}
      <div className="relative aspect-[4/3] w-full bg-[#F2EFE9] border-b border-[rgba(30,29,26,0.10)]">
        {showImage && imageUrl ? (
          <Image
            src={imageUrl}
            alt={event.title}
            fill
            sizes="(max-width: 767px) 100vw, 680px"
            className="object-contain p-3"
            onError={() => setImgError(true)}
          />
        ) : (
          <TypographicPoster
            title={event.title}
            startDate={dateStatus.startDate}
            endDate={dateStatus.endDate}
            isInvalidDate={dateStatus.isInvalid}
            venueName={event.venue_name}
          />
        )}
      </div>

      {/* 內容區 */}
      <div className="p-6 space-y-6">
        <div className="space-y-2 border-b border-[rgba(30,29,26,0.10)] pb-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-editorial-mono text-xs text-[#6E6A63]">
              {dateLine}
            </span>
            {dateStatus.isInvalid && (
              <span className="text-xs px-2 py-0.5 border border-[rgba(30,29,26,0.20)] text-[#6E6A63] rounded-[2px]">
                日期待確認
              </span>
            )}
            <span className="text-xs px-2 py-0.5 border border-[rgba(30,29,26,0.15)] text-[#6E6A63] rounded-[2px]">
              {event.is_free ? '免費參加' : '付費活動'}
            </span>
            {event.region && (
              <span className="text-xs text-[#6E6A63]">{event.region}</span>
            )}
          </div>
          <h2 className="font-serif font-bold text-2xl text-[#1E1D1A] leading-snug">
            {event.title}
          </h2>
        </div>

        {/* 完整介紹 */}
        <div>
          <h3 className="font-editorial-mono text-[11px] tracking-[0.18em] text-[#6E6A63] uppercase mb-3">
            活動介紹
          </h3>
          <p className="text-[15px] text-[#1E1D1A]/90 leading-relaxed whitespace-pre-wrap">
            {event.long_description || event.description || '目前暫無詳細介紹。'}
          </p>
        </div>

        {/* 行動按鈕 */}
        <div className="space-y-2.5 pt-2">
          <AddItineraryButton event={event} />
          {event.ticket_url?.startsWith('http') && (
            <a
              href={event.ticket_url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] flex items-center justify-center gap-2 border border-[rgba(30,29,26,0.20)] hover:border-[#B85035] text-[#1E1D1A] hover:text-[#B85035] py-2.5 rounded-[2px] font-medium text-sm transition-colors"
            >
              <ExternalLink size={15} /> 票務資訊
            </a>
          )}
          {event.source_url && (
            <a
              href={event.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] flex items-center justify-center gap-2 bg-[#F2EFE9] hover:bg-[#EAE5DC] text-[#1E1D1A] py-2.5 rounded-[2px] font-medium text-sm transition-colors border border-[rgba(30,29,26,0.10)]"
            >
              <ExternalLink size={15} /> 官方來源連結
            </a>
          )}
        </div>

        {/* 地點與地圖 */}
        <div className="pt-2 border-t border-[rgba(30,29,26,0.10)]">
          <h3 className="font-editorial-mono text-[11px] tracking-[0.18em] text-[#6E6A63] uppercase mb-2">
            活動場地
          </h3>
          <div className="flex items-center gap-2 mb-3 text-[15px] text-[#1E1D1A]">
            <MapPin size={15} className="text-[#B85035] shrink-0" />
            <span className="font-medium">{event.venue_name}</span>
          </div>
          {hasMap && (
            <div className="w-full h-48 rounded-[2px] overflow-hidden border border-[rgba(30,29,26,0.10)]">
              <EventMapWrapper event={event} />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // ── 手機：全寬底部抽屜（附清楚關閉鈕） ──
  if (isMobile) {
    return (
      <div className="fixed inset-0 z-50" onClick={handleMobileClose}>
        <div
          className="absolute inset-0 bg-[#1E1D1A]/50 transition-opacity duration-200"
          style={{ opacity: isSheetOpen ? 1 : 0 }}
        />
        <div
          className={[
            'absolute inset-x-0 bottom-0 bg-[#FAF8F4] border-t border-[rgba(30,29,26,0.15)] max-h-[90vh] flex flex-col overflow-hidden',
            'transition-transform duration-200 ease-out',
            isSheetOpen ? 'translate-y-0' : 'translate-y-full',
          ].join(' ')}
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(30,29,26,0.10)] bg-[#FAF8F4] shrink-0">
            <span className="font-editorial-mono text-[11px] tracking-[0.18em] text-[#6E6A63] uppercase">
              活動詳情
            </span>
            <button
              type="button"
              onClick={handleMobileClose}
              className="min-h-[44px] min-w-[44px] px-3 flex items-center justify-center gap-1 text-sm text-[#1E1D1A] hover:text-[#B85035] border border-[rgba(30,29,26,0.15)] rounded-[2px]"
              aria-label="關閉詳情"
            >
              <X size={16} />
              <span>關閉</span>
            </button>
          </div>
          <div className="overflow-y-auto flex-1">
            {innerContent}
          </div>
        </div>
      </div>
    );
  }

  // ── 桌機：優雅閱讀抽屜／置中閱讀框 ──
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 bg-[#1E1D1A]/50 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative bg-[#FAF8F4] border border-[rgba(30,29,26,0.15)] rounded-[2px] w-full max-w-2xl my-8 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 min-h-[44px] min-w-[44px] px-3 bg-[#FAF8F4]/95 hover:bg-[#F2EFE9] text-[#1E1D1A] border border-[rgba(30,29,26,0.20)] rounded-[2px] flex items-center justify-center gap-1 text-xs font-medium transition-colors"
          aria-label="關閉詳情"
        >
          <X size={16} />
          <span>關閉</span>
        </button>
        {innerContent}
      </div>
    </div>
  );
}
