'use client';

import Link from 'next/link';
import { EDITORIAL_TOKENS, EventImage, useUsableImage } from '@/components/EventCard';
import { EditorialInterlude, SiteMasthead } from '@/components/SiteMasthead';

export function EditorialEventDetail({
  event,
}: {
  event: {
    title: string;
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
  const image = useUsableImage(event.imageUrl);
  const meta = [
    [event.region, event.kind].filter(Boolean).join('　／　'),
    event.feeLabel,
    event.isArchived ? '已結束 · 活動存檔' : '',
  ].filter(Boolean).join('　·　');

  return (
    <div className="cr-detail-page">
      <div className="cr-detail-wrap">
        <SiteMasthead />
        <div style={{ paddingTop: 12 }}>
          <Link href="/" className="cr-nav-link" style={{ fontSize: 13, color: EDITORIAL_TOKENS.sub }}>
            ← 返回活動列表
          </Link>
        </div>

        {/* 有圖：左圖右標題；無圖：純文字刊頭，不放佔位圖 */}
        <section className={image.src ? 'cr-detail-hero has-image' : 'cr-detail-hero'} style={{ paddingTop: 20 }}>
          {image.src && (
            <div style={{ minWidth: 0 }}>
              <EventImage src={image.src} alt={event.title} maxHeight={560} onError={image.onError} />
            </div>
          )}

          <div>
            <div style={{ fontSize: 13, color: EDITORIAL_TOKENS.sub, letterSpacing: 1 }}>
              {meta}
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
                lineHeight: 1.9,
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
                  borderLeft: `2px solid ${EDITORIAL_TOKENS.teal}`,
                }}
              >
                {event.creatorStory && (
                  <div style={{ marginBottom: event.communityNote ? 18 : 0 }}>
                    <div
                      style={{
                        fontFamily: EDITORIAL_TOKENS.serif,
                        fontSize: 13,
                        fontWeight: 600,
                        color: EDITORIAL_TOKENS.teal,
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
                        color: EDITORIAL_TOKENS.teal,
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
              <div style={{ fontSize: 12, letterSpacing: 1.5, color: EDITORIAL_TOKENS.sub }}>
                時間
              </div>
              <div style={{ marginTop: 4 }}>{event.dateRange}</div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, letterSpacing: 1.5, color: EDITORIAL_TOKENS.sub }}>
                地點
              </div>
              <div style={{ marginTop: 4 }}>{event.venue}</div>
              {event.address && <div style={{ color: EDITORIAL_TOKENS.sub, fontSize: 13 }}>{event.address}</div>}
            </div>

            {event.feeLabel && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 12, letterSpacing: 1.5, color: EDITORIAL_TOKENS.sub }}>
                  入場方式
                </div>
                <div style={{ marginTop: 4 }}>{event.feeLabel}</div>
              </div>
            )}

            {event.organizer && (
              <div>
                <div style={{ fontSize: 12, letterSpacing: 1.5, color: EDITORIAL_TOKENS.sub }}>
                  主辦單位
                </div>
                <div style={{ marginTop: 4 }}>{event.organizer}</div>
              </div>
            )}
          </aside>
        </section>

        {/* 頁尾：投稿入口（與首頁同一套） */}
        <footer style={{ marginTop: 16, paddingTop: 28, borderTop: `1px solid ${EDITORIAL_TOKENS.gridline}` }}>
          <EditorialInterlude lead="沒看到你的活動？在臺東辦展覽、演出、講座或工作坊，不限官方或民間主辦，都可以免費刊登。" />
        </footer>
      </div>
    </div>
  );
}
