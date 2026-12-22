'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { EDITORIAL_TOKENS, EventPoster } from '@/components/EventCard';
import SubmitEventFormContent from '@/components/SubmitEventFormContent';

export function EditorialEventDetail({
  event,
}: {
  event: {
    no: string;
    title: string;
    shortTitle: string;
    region: string;
    kind: string;
    feeLabel?: string;
    dateRange: string;
    venue: string;
    address?: string;
    organizer?: string;
    description: string;
    officialUrl?: string;
    mapUrl?: string;
    imageUrl?: string | null;
  };
}) {
  const router = useRouter();
  const [showSubmit, setShowSubmit] = useState(false);

  return (
    <div className="cr-detail-page">
      <div className="cr-detail-wrap">
        {/* 頂部精簡導覽（不顯示我的路線） */}
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            padding: '24px 0 18px',
            borderBottom: `1px solid ${EDITORIAL_TOKENS.hair}`,
            fontSize: 13,
            color: EDITORIAL_TOKENS.sub,
          }}
        >
          <button
            type="button"
            onClick={() => router.push('/')}
            style={{
              cursor: 'pointer',
              border: 'none',
              background: 'transparent',
              padding: 0,
              color: EDITORIAL_TOKENS.ink,
              font: 'inherit',
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            ← 返回活動列表
          </button>
          <button
            type="button"
            onClick={() => setShowSubmit(true)}
            style={{
              cursor: 'pointer',
              border: 'none',
              background: 'transparent',
              padding: '0 0 2px',
              color: EDITORIAL_TOKENS.accent,
              borderBottom: `1px solid ${EDITORIAL_TOKENS.accent}`,
              font: 'inherit',
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            免費上架活動
          </button>
        </header>

        {/* 上半部：左 3:4 海報 ＋ 右側刊物標題區（無灰黑漸層橫幅） */}
        <section className="cr-detail-hero">
          <div className="cr-detail-poster-box">
            <EventPoster
              no={event.no}
              shortTitle={event.shortTitle}
              dates={event.dateRange}
              imageUrl={event.imageUrl}
              size="hero"
            />
          </div>

          <div>
            <div style={{ fontSize: 13, color: EDITORIAL_TOKENS.sub, letterSpacing: 1 }}>
              {event.region}　／　{event.kind}
              {event.feeLabel ? `　·　${event.feeLabel}` : ''}
            </div>

            <h1
              style={{
                fontFamily: EDITORIAL_TOKENS.serif,
                fontSize: 'clamp(28px, 4vw, 38px)',
                lineHeight: 1.38,
                fontWeight: 600,
                margin: '14px 0 0',
                color: EDITORIAL_TOKENS.ink,
              }}
            >
              {event.title}
            </h1>

            <div
              style={{
                fontFamily: EDITORIAL_TOKENS.mono,
                fontSize: 14,
                color: EDITORIAL_TOKENS.sub,
                marginTop: 18,
              }}
            >
              {event.dateRange}
            </div>

            <div style={{ fontSize: 15, color: EDITORIAL_TOKENS.ink, marginTop: 8 }}>
              {event.venue}
            </div>

            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 28, fontSize: 14 }}>
              {event.officialUrl && (
                <a
                  href={event.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    color: EDITORIAL_TOKENS.accent,
                    textDecoration: 'none',
                    borderBottom: `1px solid ${EDITORIAL_TOKENS.accent}`,
                    paddingBottom: 3,
                    fontWeight: 500,
                    minHeight: 44,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  前往官方資訊 →
                </a>
              )}
              {event.mapUrl && (
                <a
                  href={event.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    color: EDITORIAL_TOKENS.ink,
                    textDecoration: 'none',
                    borderBottom: `1px solid ${EDITORIAL_TOKENS.hair}`,
                    paddingBottom: 3,
                    minHeight: 44,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  在 Google 地圖查看 →
                </a>
              )}
            </div>
          </div>
        </section>

        {/* 下半部：左邊長文介紹 ＋ 右邊極簡資訊欄（無白框卡片） */}
        <section className="cr-detail-body">
          <div>
            <h2
              style={{
                fontFamily: EDITORIAL_TOKENS.serif,
                fontSize: 16,
                fontWeight: 600,
                color: EDITORIAL_TOKENS.accent,
                letterSpacing: 1,
                margin: '0 0 16px',
              }}
            >
              活動介紹
            </h2>
            <p
              style={{
                fontSize: 16,
                lineHeight: 2,
                color: EDITORIAL_TOKENS.ink,
                margin: 0,
                whiteSpace: 'pre-line',
              }}
            >
              {event.description}
            </p>
          </div>

          <aside className="cr-detail-sidebar" style={{ fontSize: 14, lineHeight: 1.8 }}>
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 11, letterSpacing: 1.5, color: EDITORIAL_TOKENS.sub }}>
                時間
              </div>
              <div style={{ marginTop: 4 }}>{event.dateRange}</div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <div style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 11, letterSpacing: 1.5, color: EDITORIAL_TOKENS.sub }}>
                地點
              </div>
              <div style={{ marginTop: 4 }}>{event.venue}</div>
              {event.address && <div style={{ color: EDITORIAL_TOKENS.sub, fontSize: 13 }}>{event.address}</div>}
            </div>

            {event.feeLabel && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 11, letterSpacing: 1.5, color: EDITORIAL_TOKENS.sub }}>
                  入場方式
                </div>
                <div style={{ marginTop: 4 }}>{event.feeLabel}</div>
              </div>
            )}

            {event.organizer && (
              <div>
                <div style={{ fontFamily: EDITORIAL_TOKENS.mono, fontSize: 11, letterSpacing: 1.5, color: EDITORIAL_TOKENS.sub }}>
                  主辦單位
                </div>
                <div style={{ marginTop: 4 }}>{event.organizer}</div>
              </div>
            )}
          </aside>
        </section>

        {/* 頁尾：邀請獨立主辦／小空間主動上架 */}
        <footer
          style={{
            marginTop: 16,
            paddingTop: 24,
            borderTop: `1px solid ${EDITORIAL_TOKENS.hair}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            fontSize: 13,
            color: EDITORIAL_TOKENS.sub,
          }}
        >
          <span>你是臺東藝文空間、獨立策展人或活動主辦方嗎？歡迎免費登錄你的活動。</span>
          <button
            type="button"
            onClick={() => setShowSubmit(true)}
            style={{
              cursor: 'pointer',
              border: 'none',
              background: 'transparent',
              padding: '0 0 2px',
              color: EDITORIAL_TOKENS.accent,
              borderBottom: `1px solid ${EDITORIAL_TOKENS.accent}`,
              font: 'inherit',
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            免費上架活動／回報資訊更新 →
          </button>
        </footer>
      </div>

      {/* 免費上架活動彈窗 */}
      {showSubmit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1D1A]/50 p-2 sm:p-8"
          onClick={(e) => { if (e.target === e.currentTarget) setShowSubmit(false); }}
        >
          <div className="bg-[#FAF8F4] border border-[rgba(0,0,0,0.12)] w-full sm:max-w-2xl flex flex-col max-h-[calc(100svh-1rem)] sm:max-h-[calc(100svh-4rem)]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-[rgba(0,0,0,0.08)] shrink-0">
              <div>
                <h2 className="font-serif font-bold text-[#1E1D1A] text-xl">免費上架活動／更新資訊</h2>
                <p className="text-xs text-[#6E6A63] mt-0.5">歡迎臺東藝文空間、獨立策展人與主辦方主動登錄</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmit(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#6E6A63] hover:text-[#1E1D1A]"
                aria-label="關閉"
              >
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-6">
              <SubmitEventFormContent
                onSuccess={() => setShowSubmit(false)}
                onCancel={() => setShowSubmit(false)}
                successButtonLabel="關閉"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
