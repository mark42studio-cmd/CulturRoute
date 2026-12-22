'use client';

import React, { useEffect, useState } from 'react';
import { MapPin, ArrowUpRight, Plus, Check } from 'lucide-react';
import type { Event } from '@/types';
import {
  isValidPosterUrl,
  formatDateMono,
  getEventDateStatus,
} from '@/lib/eventUtils';

interface EventProps {
  event: Event;
  todayStr: string;
  tripStart?: string;
  tripEnd?: string;
  isAdded?: boolean;
  onQuickAdd?: (e: React.MouseEvent, event: Event) => void;
  onOpenDetail?: (event: Event) => void;
  onImageError?: (eventId: string) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

/** 獨立刊物風預設海報：和紙淺底 + 1px 細框 + Noto Serif TC 標題 + 等寬日期 */
export const TypographicPoster = ({
  title,
  startDate,
  endDate,
  isInvalidDate,
  venueName,
}: {
  title: string;
  startDate: string;
  endDate: string;
  isInvalidDate: boolean;
  venueName?: string;
}) => {
  const dateLine = isInvalidDate
    ? 'DATE TO BE CONFIRMED'
    : endDate && endDate !== startDate
      ? `${formatDateMono(startDate)} — ${formatDateMono(endDate)}`
      : formatDateMono(startDate);

  return (
    <div
      className="absolute inset-0 bg-[#F2EFE9] p-4 flex flex-col justify-between select-none"
      aria-label={title}
    >
      <div className="h-full w-full border border-[rgba(30,29,26,0.14)] p-4 flex flex-col justify-between bg-[#FAF8F4]/60">
        <div className="flex items-center justify-between gap-2 border-b border-[rgba(30,29,26,0.10)] pb-2">
          <span className="font-editorial-mono text-[10px] tracking-[0.18em] text-[#6E6A63] uppercase">
            TAITUNG ARCHIVE
          </span>
          <span className="font-editorial-mono text-[11px] text-[#6E6A63]">
            {dateLine}
          </span>
        </div>

        <div className="my-auto py-3">
          <p className="font-serif font-bold text-lg sm:text-xl text-[#1E1D1A] leading-snug line-clamp-3">
            {title}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[rgba(30,29,26,0.10)] pt-2">
          <span className="text-xs text-[#6E6A63] truncate">
            {venueName || '臺東'}
          </span>
          <span className="font-editorial-mono text-[10px] tracking-[0.16em] text-[#6E6A63] uppercase shrink-0">
            CULTUREROUTE.TW
          </span>
        </div>
      </div>
    </div>
  );
};

/** 統一海報元件：滿版貼齊（object-cover object-top）；任一無圖或 onError 立即降級並通知父層 */
export const EventPoster = ({
  event,
  startDate,
  endDate,
  isInvalidDate,
  fit = 'cover',
  onImageError,
}: {
  event: Event;
  startDate: string;
  endDate: string;
  isInvalidDate: boolean;
  fit?: 'cover' | 'contain';
  onImageError?: (eventId: string) => void;
}) => {
  const rawImageUrl = event.image_captured || event.engagement_metrics?.image_captured;
  const isSafeUrl = isValidPosterUrl(rawImageUrl);
  const imageUrl = isSafeUrl && rawImageUrl ? encodeURI(rawImageUrl) : null;
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl, event.id]);

  const handleFail = () => {
    setImgError(true);
    onImageError?.(event.id);
  };

  if (!imageUrl || imgError) {
    return (
      <TypographicPoster
        title={event.title}
        startDate={startDate}
        endDate={endDate}
        isInvalidDate={isInvalidDate}
        venueName={event.venue_name}
      />
    );
  }

  return (
    <img
      src={imageUrl}
      alt={event.title}
      loading="lazy"
      className={fit === 'cover' ? 'w-full h-full object-cover object-top' : 'w-full h-full object-contain'}
      onError={handleFail}
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth === 0) handleFail();
      }}
    />
  );
};

const EventCard = ({
  event,
  todayStr,
  tripStart,
  tripEnd,
  isAdded = false,
  onQuickAdd,
  onOpenDetail,
  onImageError,
  onMouseEnter,
  onMouseLeave,
}: EventProps) => {
  const dateStatus = getEventDateStatus(event, todayStr, tripStart, tripEnd);

  const dateDisplay = dateStatus.isInvalid
    ? '日期待確認'
    : dateStatus.endDate && dateStatus.endDate !== dateStatus.startDate
      ? `${formatDateMono(dateStatus.startDate)} – ${formatDateMono(dateStatus.endDate)}`
      : formatDateMono(dateStatus.startDate);

  const hasCoords = typeof event.latitude === 'number' && typeof event.longitude === 'number';

  return (
    <article
      className="flex flex-col h-full w-full min-w-0 bg-[#FAF8F4] border border-[rgba(30,29,26,0.10)] rounded-[2px] hover:border-[rgba(30,29,26,0.35)] transition-colors cursor-pointer overflow-hidden"
      onClick={() => onOpenDetail?.(event)}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {/* ── 海報框：滿版緊密貼合卡片上緣（aspect-[16/10] object-cover object-top） ── */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F2EFE9] border-b border-[rgba(30,29,26,0.10)]">
        <EventPoster
          event={event}
          startDate={dateStatus.startDate}
          endDate={dateStatus.endDate}
          isInvalidDate={dateStatus.isInvalid}
          fit="cover"
          onImageError={onImageError}
        />
      </div>

      {/* ── 目錄內容區 ── */}
      <div className="flex flex-col flex-1 p-5 gap-3">
        {/* 日期 + 停留期間狀態標記 */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="font-editorial-mono text-[13px] text-[#6E6A63]">
            {dateDisplay}
          </span>
          <div className="flex items-center gap-2">
            {dateStatus.label && (
              <span
                className={
                  dateStatus.isWarning
                    ? 'text-xs px-2 py-0.5 border border-[rgba(30,29,26,0.18)] text-[#6E6A63] rounded-[2px]'
                    : 'text-xs font-medium px-2 py-0.5 bg-[#B85035] text-[#FAF8F4] rounded-[2px]'
                }
              >
                {dateStatus.label}
              </span>
            )}
            {event.region && (
              <span className="text-xs text-[#6E6A63]">{event.region}</span>
            )}
          </div>
        </div>

        {/* 標題 */}
        <h3 className="font-serif font-bold text-[19px] text-[#1E1D1A] leading-snug line-clamp-2 break-words">
          {event.title}
        </h3>

        {/* 摘要：內文字級 >= 15px */}
        <p className="text-[15px] text-[#6E6A63] line-clamp-2 leading-relaxed">
          {event.description || event.long_description || '臺東藝文展演活動。'}
        </p>

        {/* 底部場地與操作 */}
        <div className="mt-auto pt-4 border-t border-[rgba(30,29,26,0.10)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0 text-[13px] text-[#6E6A63]">
            <MapPin size={14} className="shrink-0 text-[#6E6A63]" />
            <span className="truncate">{event.venue_name}</span>
            {!hasCoords && (
              <span className="shrink-0 text-[11px] text-[#6E6A63]/70">（未標座標）</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onQuickAdd && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickAdd(e, event);
                }}
                aria-label={isAdded ? '已加入我的路線' : '加入我的路線'}
                className={[
                  'min-h-[44px] px-3 text-xs font-medium rounded-[2px] border transition-colors flex items-center gap-1',
                  isAdded
                    ? 'bg-[#B85035] border-[#B85035] text-[#FAF8F4]'
                    : 'bg-[#FAF8F4] border-[rgba(30,29,26,0.20)] text-[#1E1D1A] hover:border-[#B85035] hover:text-[#B85035]',
                ].join(' ')}
              >
                {isAdded ? <Check size={14} /> : <Plus size={14} />}
                <span>{isAdded ? '已加入' : '加入路線'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail?.(event);
              }}
              className="min-h-[44px] px-2.5 text-xs font-medium text-[#1E1D1A] hover:text-[#B85035] transition-colors flex items-center gap-1"
            >
              <span>閱讀詳情</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

export default EventCard;
