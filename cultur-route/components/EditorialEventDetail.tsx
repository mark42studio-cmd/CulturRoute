'use client';

import Link from 'next/link';
import { EDITORIAL_TOKENS, EventPoster } from '@/components/EventCard';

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
    creatorStory?: string;
    communityNote?: string;
    isArchived?: boolean;
  };
}) {
  return (
    <div className="cr-detail-page">
      <div className="cr-detail-wrap">
        {/* 頂部精簡導覽（不顯示我的路線，固定顯示 ＋ 免費投稿活動） */}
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
          <Link
            href="/"
            style={{
              color: EDITORIAL_TOKENS.ink,
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            ← 返回活動列表
          </Link>
          <Link
            href="/submit-event"
            style={{
              color: EDITORIAL_TOKENS.accent,
              borderBottom: `1px solid ${EDITORIAL_TOKENS.accent}`,
              paddingBottom: 2,
              fontWeight: 500,
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
              whiteSpace: 'nowrap',
            }}
          >
            ＋ 免費投稿活動
          </Link>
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
              {event.isArchived ? '　·　已結束 · 活動存檔' : ''}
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
              {/* 暫時隱藏「在 Google 地圖查看 →」（保留 mapUrl 欄位）
              {event.mapUrl && (
                <a
                  href={event.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ ... }}
                >
                  在 Google 地圖查看 →
                </a>
              )}
              */}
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

            {(event.creatorStory || event.communityNote) && (
              <blockquote
                style={{
                  margin: '32px 0 0',
                  padding: '2px 0 2px 20px',
                  borderLeft: `2px solid ${EDITORIAL_TOKENS.accent}`,
                }}
              >
                {event.creatorStory && (
                  <div style={{ marginBottom: event.communityNote ? 18 : 0 }}>
                    <div
                      style={{
                        fontFamily: EDITORIAL_TOKENS.serif,
                        fontSize: 13,
                        fontWeight: 600,
                        color: EDITORIAL_TOKENS.accent,
                        letterSpacing: 0.6,
                        marginBottom: 6,
                      }}
                    >
                      這次是誰在做？
                    </div>
                    <p
                      style={{
                        fontSize: 15,
                        lineHeight: 1.9,
                        color: EDITORIAL_TOKENS.ink,
                        margin: 0,
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {event.creatorStory}
                    </p>
                  </div>
                )}

                {event.communityNote && (
                  <div>
                    <div
                      style={{
                        fontFamily: EDITORIAL_TOKENS.serif,
                        fontSize: 13,
                        fontWeight: 600,
                        color: EDITORIAL_TOKENS.accent,
                        letterSpacing: 0.6,
                        marginBottom: 6,
                      }}
                    >
                      給臺東同好的一句話／開放連結
                    </div>
                    <p
                      style={{
                        fontSize: 15,
                        lineHeight: 1.9,
                        color: EDITORIAL_TOKENS.ink,
                        margin: 0,
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {event.communityNote}
                    </p>
                  </div>
                )}
              </blockquote>
            )}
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
          <span>沒看到你的活動？不限官方主辦，歡迎臺東藝文空間與獨立創作者登錄。</span>
          <Link
            href="/submit-event"
            style={{
              color: EDITORIAL_TOKENS.accent,
              borderBottom: `1px solid ${EDITORIAL_TOKENS.accent}`,
              paddingBottom: 2,
              fontWeight: 500,
              minHeight: 44,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            2 分鐘免費上架 →
          </Link>
        </footer>
      </div>
    </div>
  );
}
