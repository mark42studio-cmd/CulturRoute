'use client';

import React, { useEffect, useState } from 'react';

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
 * 3:4 活動縮圖／海報
 * - 有合法 imageUrl 時直接滿版裁切顯示（無白框、無陰影）
 * - 無圖或載入失敗時自動降級為純文字極簡展覽海報
 */
export function EventPoster({
  no,
  shortTitle,
  dates,
  imageUrl,
  size = 'thumb',
}: {
  no: string;
  shortTitle: string;
  dates: string;
  imageUrl?: string | null;
  size?: 'hero' | 'thumb';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const isThumb = size === 'thumb';

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (imageUrl && !imgFailed) {
    return (
      <div
        style={{
          aspectRatio: '3 / 4',
          width: '100%',
          background: EDITORIAL_TOKENS.posterBg,
          overflow: 'hidden',
        }}
      >
        <img
          src={imageUrl}
          alt={shortTitle}
          loading="lazy"
          onError={() => setImgFailed(true)}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth === 0) setImgFailed(true);
          }}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        aspectRatio: '3 / 4',
        width: '100%',
        background: EDITORIAL_TOKENS.posterBg,
        color: EDITORIAL_TOKENS.ink,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: isThumb ? '10px 9px' : '20px 18px',
        overflow: 'hidden',
        fontFamily: EDITORIAL_TOKENS.serif,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontFamily: EDITORIAL_TOKENS.mono,
          fontSize: isThumb ? 8 : 10,
          letterSpacing: isThumb ? 0.6 : 1.5,
          opacity: 0.72,
        }}
      >
        <span>{isThumb ? 'ROUTE' : 'CULTURE ROUTE'}</span>
        <span>{no}</span>
      </div>

      <div
        style={{
          fontSize: isThumb ? 15 : 28,
          lineHeight: isThumb ? 1.35 : 1.25,
          fontWeight: 600,
          letterSpacing: isThumb ? 0.5 : 1.5,
          writingMode: isThumb ? 'horizontal-tb' : 'vertical-rl',
          alignSelf: isThumb ? 'flex-start' : 'center',
          maxHeight: isThumb ? 'none' : '62%',
          wordBreak: 'break-word',
          overflow: 'hidden',
        }}
      >
        {shortTitle}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 6 }}>
        <span style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: isThumb ? 8 : 10, letterSpacing: 0.4 }}>
          {dates.replace('站上寫 ', '')}
        </span>
        <span
          style={{
            width: isThumb ? 12 : 22,
            height: 1,
            background: EDITORIAL_TOKENS.accent,
            display: 'inline-block',
            marginBottom: 4,
            flexShrink: 0,
          }}
        />
      </div>
    </div>
  );
}

/** 單筆活動列（無外框、1px 上細線、左小直圖＋右文字） */
export function EditorialEventItem({
  event,
  indexNo,
  inStay,
  statusLabel,
  isOpen,
  isSaved,
  onToggleOpen,
  onToggleSave,
  onMouseEnter,
  onMouseLeave,
  detailNode,
}: {
  event: {
    id: string;
    title: string;
    shortTitle: string;
    region: string;
    kind: string;
    dates: string;
    line: string;
    imageUrl?: string | null;
  };
  indexNo: string;
  inStay: boolean;
  statusLabel: string;
  isOpen: boolean;
  isSaved: boolean;
  onToggleOpen: () => void;
  onToggleSave: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  detailNode?: React.ReactNode;
}) {
  return (
    <article
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        borderTop: `1px solid ${EDITORIAL_TOKENS.hair}`,
        padding: '28px 0',
        opacity: inStay ? 1 : 0.58,
      }}
    >
      <div className="cr-card-row">
        <button type="button" className="cr-btn" onClick={onToggleOpen} aria-label={event.title}>
          <EventPoster
            no={indexNo}
            shortTitle={event.shortTitle}
            dates={event.dates}
            imageUrl={event.imageUrl}
            size="thumb"
          />
        </button>

        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 12,
              fontSize: 12,
              color: EDITORIAL_TOKENS.sub,
              letterSpacing: 1,
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {event.region}　／　{event.kind}
            </span>
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                color: inStay ? EDITORIAL_TOKENS.accent : EDITORIAL_TOKENS.sub,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <StatusDot on={inStay} />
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

          <div style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 13, color: EDITORIAL_TOKENS.sub, marginTop: 8 }}>
            {event.dates}
          </div>

          <p style={{ fontSize: 15, lineHeight: 1.8, color: EDITORIAL_TOKENS.sub, margin: '8px 0 0' }}>
            {event.line}
          </p>

          <div style={{ display: 'flex', gap: 20, marginTop: 14, fontSize: 13 }}>
            <button
              type="button"
              className="cr-btn"
              onClick={onToggleOpen}
              style={{
                color: EDITORIAL_TOKENS.ink,
                borderBottom: `1px solid ${EDITORIAL_TOKENS.hair}`,
                paddingBottom: 2,
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              {isOpen ? '收合' : '閱讀詳情'}
            </button>
            {/* 暫時隱藏收藏按鈕（保留邏輯）
            <button
              type="button"
              className="cr-btn"
              onClick={onToggleSave}
              style={{
                color: isSaved ? EDITORIAL_TOKENS.accent : EDITORIAL_TOKENS.sub,
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              {isSaved ? '✓ 已收藏' : '＋ 收藏'}
            </button>
            */}
          </div>
        </div>
      </div>

      {isOpen && detailNode && <div className="cr-detail-grid">{detailNode}</div>}
    </article>
  );
}
