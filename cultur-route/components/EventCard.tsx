'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

export const EDITORIAL_TOKENS = {
  bg: '#FAF8F4',
  ink: '#1E1D1A',
  sub: '#6E6A63',
  accent: '#B85035',
  posterBg: '#EFEAE1',
  hair: 'rgba(0, 0, 0, 0.08)',
  serif: "var(--font-noto-serif-tc), 'Noto Serif TC', 'Source Han Serif TC', 'Songti TC', Georgia, serif",
  sans: "var(--font-noto-sans-tc), 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif",
  mono: "var(--font-jetbrains-mono), 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace",
} as const;

/** 期間狀態小圓點 */
export function StatusDot({ on }: { on: boolean }) {
  return (
    <span
      style={{
        width: 7,
        height: 7,
        borderRadius: 999,
        background: on ? EDITORIAL_TOKENS.accent : 'transparent',
        border: `1px solid ${on ? EDITORIAL_TOKENS.accent : EDITORIAL_TOKENS.sub}`,
        display: 'inline-block',
        flex: '0 0 auto',
      }}
    />
  );
}

/**
 * 活動圖片：依原比例完整顯示，不裁切、不放大。
 * 沒有圖或載入失敗時不放任何佔位圖，由呼叫端改用純文字版面。
 */
export function EventImage({
  src,
  alt,
  maxHeight,
  onError,
}: {
  src: string;
  alt: string;
  maxHeight: number;
  onError: () => void;
}) {
  const ref = useRef<HTMLImageElement>(null);

  // SSR 頁面的圖片可能在 hydration 前就載入失敗，掛載後補檢查一次
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) onError();
  }, [src, onError]);

  return (
    <img
      ref={ref}
      src={src}
      alt={alt}
      loading="lazy"
      onError={onError}
      style={{ display: 'block', maxWidth: '100%', maxHeight, width: 'auto', height: 'auto' }}
    />
  );
}

/** 記錄「哪個網址載入失敗」，網址換了就自動重試 */
export function useUsableImage(url?: string | null) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const onError = useCallback(() => setFailedUrl(url ?? null), [url]);
  return { src: url && url !== failedUrl ? url : null, onError };
}

/** 單筆活動：有圖以圖為主，無圖就是純文字條目（1px 上細線，無外框） */
export function EditorialEventItem({
  event,
  highlight,
  dimmed = false,
  statusLabel,
  isOpen,
  onToggleOpen,
  onMouseEnter,
  onMouseLeave,
  detailNode,
}: {
  event: {
    id: string;
    title: string;
    venue: string;
    region: string;
    kind: string;
    dates: string;
    line: string;
    imageUrl?: string | null;
  };
  /** 狀態圓點亮起（進行中／期間內） */
  highlight: boolean;
  /** 僅在使用者指定日期且活動不在期間內時降低視覺強度 */
  dimmed?: boolean;
  statusLabel: string;
  isOpen: boolean;
  isSaved?: boolean;
  onToggleOpen: () => void;
  onToggleSave?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  detailNode?: React.ReactNode;
}) {
  const image = useUsableImage(event.imageUrl);
  const meta = [event.region, event.kind].filter(Boolean).join('　／　');

  return (
    <article
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        borderTop: `1px solid ${EDITORIAL_TOKENS.hair}`,
        padding: '32px 0',
        opacity: dimmed ? 0.8 : 1,
        minWidth: 0,
      }}
    >
      {image.src && (
        <button type="button" className="cr-btn" onClick={onToggleOpen} aria-label={event.title} style={{ display: 'block', marginBottom: 18 }}>
          <EventImage src={image.src} alt={event.title} maxHeight={440} onError={image.onError} />
        </button>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '4px 12px',
          fontSize: 12,
          color: EDITORIAL_TOKENS.sub,
          letterSpacing: 1,
        }}
      >
        <span>{meta}</span>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            marginLeft: meta ? 'auto' : 0,
            color: highlight ? EDITORIAL_TOKENS.accent : EDITORIAL_TOKENS.sub,
          }}
        >
          <StatusDot on={highlight} />
          {statusLabel}
        </span>
      </div>

      <button type="button" className="cr-btn" onClick={onToggleOpen} style={{ display: 'block', marginTop: 10 }}>
        <h3
          style={{
            fontFamily: EDITORIAL_TOKENS.serif,
            fontSize: 21,
            lineHeight: 1.5,
            fontWeight: 600,
            margin: 0,
            color: EDITORIAL_TOKENS.ink,
          }}
        >
          {event.title}
        </h3>
      </button>

      <div style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 13, color: EDITORIAL_TOKENS.sub, marginTop: 10 }}>
        {event.dates}
      </div>
      <div style={{ fontSize: 14, color: EDITORIAL_TOKENS.ink, marginTop: 4 }}>{event.venue}</div>

      {event.line && (
        <p style={{ fontSize: 14, lineHeight: 1.85, color: EDITORIAL_TOKENS.sub, margin: '10px 0 0' }}>
          {event.line}
        </p>
      )}

      {/* 收藏按鈕暫時隱藏（isSaved／onToggleSave 介面保留） */}
      <button
        type="button"
        className="cr-btn"
        onClick={onToggleOpen}
        style={{
          marginTop: 8,
          fontSize: 13,
          color: EDITORIAL_TOKENS.ink,
          minHeight: 44,
          display: 'inline-flex',
          alignItems: 'center',
          textDecoration: 'underline',
          textUnderlineOffset: 6,
          textDecorationColor: 'rgba(0, 0, 0, 0.2)',
        }}
      >
        {isOpen ? '收合' : '閱讀詳情'}
      </button>

      {isOpen && detailNode && <div className="cr-detail-grid">{detailNode}</div>}
    </article>
  );
}
