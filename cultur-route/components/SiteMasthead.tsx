import Link from 'next/link';

/** 全站共用刊頭：首頁、活動詳情頁、投稿頁同一套 */
export function SiteMasthead({ showSubmit = true }: { showSubmit?: boolean }) {
  return (
    <nav className="cr-nav" style={{ alignItems: 'center' }}>
      <Link href="/" className="cr-nav-brand">
        CultureRoute 臺東藝文
      </Link>
      <div className="cr-nav-links">
        <Link href="/#tour-event-grid" className={showSubmit ? 'cr-nav-link cr-nav-explore' : 'cr-nav-link'}>
          探索活動
        </Link>
        {showSubmit && (
          <Link href="/submit-event" className="cr-submit-btn">
            ＋ 免費投稿活動
          </Link>
        )}
      </div>
    </nav>
  );
}

/** 投稿邀請：一段清楚的說明＋明顯按鈕 */
export function SubmitInvite({ lead, solid = false }: { lead: string; solid?: boolean }) {
  return (
    <div className="cr-invite">
      <p>{lead}</p>
      <Link href="/submit-event" className={solid ? 'cr-submit-btn is-solid' : 'cr-submit-btn'}>
        免費刊登活動
      </Link>
    </div>
  );
}
