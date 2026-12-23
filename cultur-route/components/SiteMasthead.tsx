import Link from 'next/link';

function getIssueLabel(): string {
  const now = new Date();
  const taipei = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
  const y = taipei.getFullYear();
  const m = taipei.getMonth() + 1;
  const season = m >= 3 && m <= 5 ? '春季號' : m >= 6 && m <= 8 ? '夏季號' : m >= 9 && m <= 11 ? '秋季號' : '冬季號';
  return `${y}.${String(m).padStart(2, '0')} ${season}`;
}

/** 實體雙週報報頭：上粗 2px、下細 1px，左刊名＋期號，右朱印橘紅印章按鈕 */
export function SiteMasthead({
  showSubmit = true,
  asHeading = false,
}: {
  showSubmit?: boolean;
  asHeading?: boolean;
}) {
  const issueLabel = getIssueLabel();

  return (
    <header className="cr-masthead">
      <div className="cr-masthead-inner">
        <div className="cr-masthead-brand">
          {asHeading ? (
            <h1 id="tour-home-header" className="cr-masthead-title" style={{ margin: 0 }}>
              <Link href="/" style={{ color: 'inherit', textDecoration: 'none' }}>
                你若來台東
              </Link>
            </h1>
          ) : (
            <Link href="/" className="cr-masthead-title">
              你若來台東
            </Link>
          )}
          <div className="cr-masthead-meta">
            <span>臺東藝文雙週報</span>
            <span aria-hidden="true">·</span>
            <span className="cr-masthead-issue">{issueLabel}</span>
          </div>
        </div>
      </div>

      <div className="cr-masthead-actions">
        <Link
          href="/#tour-event-grid"
          className={showSubmit ? 'cr-nav-link cr-nav-explore' : 'cr-nav-link'}
        >
          當期目錄
        </Link>
        {showSubmit && (
          <Link href="/submit-event" className="cr-stamp-btn">
            ＋ 免費刊登活動
          </Link>
        )}
      </div>
    </header>
  );
}

/** 編輯部徵稿橫幅（細虛線分類廣告框風格） */
export function EditorialInterlude({
  lead = '在臺東辦展覽、演出、講座或工作坊？不限官民，免費刊登你的活動',
}: {
  lead?: string;
}) {
  return (
    <aside className="cr-interlude" aria-label="編輯部徵稿">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <span
          className="cr-vertical-stamp"
          style={{
            border: '1px solid #1E4D5C',
            padding: '4px 3px',
            fontSize: 11,
            lineHeight: 1.1,
            flexShrink: 0,
          }}
        >
          徵稿
        </span>
        <p style={{ margin: 0, fontSize: 14, color: '#161614', lineHeight: 1.7 }}>
          {lead}
        </p>
      </div>
      <Link
        href="/submit-event"
        style={{
          color: '#C84B31',
          fontWeight: 600,
          fontSize: 14,
          textDecoration: 'underline',
          textUnderlineOffset: 5,
          minHeight: 44,
          display: 'inline-flex',
          alignItems: 'center',
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        免費刊登活動 →
      </Link>
    </aside>
  );
}
