'use client';

import React, { useCallback, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

export const EDITORIAL_TOKENS = {
  bg: '#F5F2EB',
  surface: '#EAE5DC',
  posterBg: '#EAE5DC',
  ink: '#161614',
  sub: '#5A5852',
  gridline: '#D8D3C8',
  hair: '#D8D3C8',
  teal: '#1E4D5C',
  accent: '#1E4D5C',
  stamp: '#C84B31',
  serif: "var(--font-noto-serif-tc), 'Noto Serif TC', 'Source Han Serif TC', 'Songti TC', Georgia, serif",
  sans: "var(--font-noto-sans-tc), 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif",
  mono: "var(--font-jetbrains-mono), 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace",
} as const;

/** 期間狀態小圓點：進行中／期間內使用朱印橘紅 #C84B31 */
export function StatusDot({ on }: { on: boolean }) {
  return (
    <span
      style={{
        width: 7,
        height: 7,
        borderRadius: 999,
        background: on ? EDITORIAL_TOKENS.stamp : 'transparent',
        border: `1px solid ${on ? EDITORIAL_TOKENS.stamp : EDITORIAL_TOKENS.sub}`,
        display: 'inline-block',
        flex: '0 0 auto',
      }}
    />
  );
}

/** 詳情頁活動圖片：Next.js Image 優化＋自動依原比例完整呈現，載入失敗則隱藏 */
export function EventImage({
  src,
  alt,
  maxHeight,
  onError,
  sizes = '(max-width: 768px) 100vw, 360px',
}: {
  src: string;
  alt: string;
  maxHeight: number;
  onError: () => void;
  sizes?: string;
}) {
  return (
    <div
      style={{
        background: EDITORIAL_TOKENS.surface,
        border: `1px solid ${EDITORIAL_TOKENS.gridline}`,
        padding: 8,
        display: 'inline-block',
        maxWidth: '100%',
      }}
    >
      <Image
        src={src}
        alt={alt}
        width={720}
        height={960}
        sizes={sizes}
        quality={75}
        loading="lazy"
        onError={onError}
        style={{
          display: 'block',
          width: 'auto',
          height: 'auto',
          maxWidth: '100%',
          maxHeight,
          objectFit: 'contain',
          boxShadow: '0 2px 8px rgba(22, 22, 20, 0.12)',
        }}
      />
    </div>
  );
}

/** 記錄「哪個網址載入失敗」，網址換了就自動重試 */
export function useUsableImage(url?: string | null) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const onError = useCallback(() => setFailedUrl(url ?? null), [url]);
  return { src: url && url !== failedUrl ? url : null, onError };
}

/** 拆解日期字串供票券存根大字排版（例如 2026.12.03 – 2026.12.25 -> 12.03 / 12.25） */
function formatTicketDates(dates: string): { top: string; bottom: string | null } {
  const matches = dates.match(/\d{4}\.(\d{2}\.\d{2})/g);
  if (!matches || matches.length === 0) {
    return { top: dates.replace(/^站上寫\s*/, ''), bottom: null };
  }
  const short = matches.map(m => m.slice(5));
  if (short.length === 1 || short[0] === short[1]) {
    return { top: short[0], bottom: null };
  }
  return { top: short[0], bottom: short[1] };
}

/** 無圖活動：實體票券／日曆撕頁風格日期色塊 */
function TicketStub({
  dates,
  kind,
  region,
}: {
  dates: string;
  kind?: string;
  region?: string;
}) {
  const { top, bottom } = formatTicketDates(dates);
  const stampText = (kind || '藝文').slice(0, 3);

  return (
    <div className="cr-ticket-stub" aria-hidden="true">
      <div className="cr-ticket-left">
        <span
          className="font-editorial-mono"
          style={{
            fontSize: 10,
            letterSpacing: '0.12em',
            color: EDITORIAL_TOKENS.sub,
          }}
        >
          {region || '臺東現場'}
        </span>
        <div>
          <div
            className="font-editorial-mono"
            style={{
              fontSize: 'clamp(16px, 2vw, 21px)',
              fontWeight: 700,
              lineHeight: 1.1,
              color: EDITORIAL_TOKENS.teal,
              letterSpacing: '-0.02em',
            }}
          >
            {top}
          </div>
          {bottom && (
            <div
              className="font-editorial-mono"
              style={{
                fontSize: 12,
                fontWeight: 500,
                color: EDITORIAL_TOKENS.sub,
                marginTop: 2,
              }}
            >
              – {bottom}
            </div>
          )}
        </div>
      </div>
      <div className="cr-ticket-right">
        <span className="cr-vertical-stamp">{stampText}</span>
      </div>
    </div>
  );
}

/** 固定 4:3 左側縮圖：橫圖滿版裁切，直式海報採美術館裝裱法居中，無圖顯示票券色塊 */
function CatalogThumb({
  src,
  alt,
  dates,
  kind,
  region,
  onError,
}: {
  src: string | null;
  alt: string;
  dates: string;
  kind?: string;
  region?: string;
  onError: () => void;
}) {
  const [isPortrait, setIsPortrait] = useState(false);

  if (!src) {
    return <TicketStub dates={dates} kind={kind} region={region} />;
  }

  return (
    <div className={isPortrait ? 'cr-thumb-box is-portrait' : 'cr-thumb-box'}>
      {isPortrait ? (
        <div className="cr-thumb-portrait-frame">
          <Image
            src={src}
            alt={alt}
            fill
            sizes="(max-width: 768px) 112px, 180px"
            quality={75}
            loading="lazy"
            onError={onError}
            style={{ objectFit: 'contain' }}
          />
        </div>
      ) : (
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(max-width: 768px) 112px, 180px"
          quality={75}
          loading="lazy"
          onLoad={e => {
            const img = e.currentTarget;
            if (img.naturalHeight > img.naturalWidth * 1.05) {
              setIsPortrait(true);
            }
          }}
          onError={onError}
          style={{ objectFit: 'cover' }}
        />
      )}
    </div>
  );
}

/** 雙週報等高水平條目（固定左 4:3 縮圖或票券色塊 ＋ 右文字資訊） */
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
  /** 進行中／期間內亮起朱印橘紅圓點 */
  highlight: boolean;
  /** 僅在使用者指定特定日期區間且活動不在期間內時微降透明度至 0.78 */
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
      className="cr-row"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        opacity: dimmed ? 0.78 : 1,
        minWidth: 0,
      }}
    >
      <div className="cr-row-main">
        <button
          type="button"
          className="cr-btn"
          onClick={onToggleOpen}
          aria-label={event.title}
          style={{ display: 'block', flexShrink: 0 }}
        >
          <CatalogThumb
            src={image.src}
            alt={event.title}
            dates={event.dates}
            kind={event.kind}
            region={event.region}
            onError={image.onError}
          />
        </button>

        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '4px 12px',
              fontSize: 12,
              color: EDITORIAL_TOKENS.sub,
              letterSpacing: '0.06em',
            }}
          >
            <span>{meta || '文化現場'}</span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                marginLeft: 'auto',
                color: highlight ? EDITORIAL_TOKENS.stamp : EDITORIAL_TOKENS.sub,
                fontWeight: highlight ? 600 : 400,
              }}
            >
              <StatusDot on={highlight} />
              {statusLabel}
            </span>
          </div>

          <button
            type="button"
            className="cr-btn"
            onClick={onToggleOpen}
            style={{ display: 'block', marginTop: 6, width: '100%' }}
          >
            <h3
              style={{
                fontFamily: EDITORIAL_TOKENS.serif,
                fontSize: 'clamp(18px, 2vw, 21px)',
                lineHeight: 1.45,
                fontWeight: 700,
                margin: 0,
                color: EDITORIAL_TOKENS.ink,
              }}
            >
              {event.title}
            </h3>
          </button>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              gap: '4px 14px',
              marginTop: 6,
            }}
          >
            <span
              className="font-editorial-mono"
              style={{ fontSize: 13, color: EDITORIAL_TOKENS.teal, fontWeight: 500 }}
            >
              {event.dates}
            </span>
            <span style={{ fontSize: 14, color: EDITORIAL_TOKENS.ink }}>{event.venue}</span>
          </div>

          {event.line && (
            <p
              style={{
                fontSize: 14,
                lineHeight: 1.75,
                color: EDITORIAL_TOKENS.sub,
                margin: '6px 0 0',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {event.line}
            </p>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 6 }}>
            <button
              type="button"
              className="cr-btn"
              onClick={onToggleOpen}
              style={{
                fontSize: 13,
                color: EDITORIAL_TOKENS.teal,
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'underline',
                textUnderlineOffset: 5,
                fontWeight: 500,
              }}
            >
              {isOpen ? '收合詳情' : '閱讀詳情'}
            </button>
            <Link
              href={`/event/${event.id}`}
              style={{
                fontSize: 13,
                color: EDITORIAL_TOKENS.sub,
                minHeight: 44,
                display: 'inline-flex',
                alignItems: 'center',
                textDecoration: 'none',
              }}
            >
              獨立頁 →
            </Link>
          </div>
        </div>
      </div>

      {isOpen && detailNode && <div className="cr-detail-grid">{detailNode}</div>}
    </article>
  );
}
