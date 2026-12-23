import { Resend } from 'resend';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://cultureroute.vercel.app').replace(/\/$/, '');
const DEFAULT_FROM = '你若來台東 <onboarding@resend.dev>';

function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error('尚未設定 RESEND_API_KEY 環境變數');
  }
  return new Resend(apiKey);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 核准上架通知信（僅限後台管理員手動核准時呼叫） */
export async function sendApprovalEmail({
  to,
  title,
  eventId,
}: {
  to: string;
  title: string;
  eventId?: string | null;
}) {
  const resend = getResendClient();
  const from = process.env.RESEND_FROM_EMAIL || DEFAULT_FROM;
  const eventUrl = eventId ? `${SITE_URL}/event/${eventId}` : SITE_URL;

  const safeTitle = escapeHtml(title);
  const safeUrl = escapeHtml(eventUrl);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Noto Sans TC', sans-serif; color: #161614; background: #F5F2EB; padding: 28px 24px; line-height: 1.8;">
      <div style="max-width: 540px; margin: 0 auto; background: #FFFFFF; border: 1px solid #D8D3C8; padding: 28px;">
        <p style="margin: 0 0 12px; font-size: 13px; color: #5A5852;">你若來台東 · 臺東藝文佈告欄</p>
        <h1 style="margin: 0 0 16px; font-size: 20px; color: #161614;">您的活動已上架！</h1>
        <p style="margin: 0 0 14px; font-size: 15px;">您好，感謝您投件分享「<strong>${safeTitle}</strong>」。</p>
        <p style="margin: 0 0 20px; font-size: 15px;">我們已完成確認並將活動刊登到臺東藝文佈告欄，歡迎前往查看與分享給朋友：</p>
        <p style="margin: 0 0 22px;">
          <a href="${safeUrl}" style="display: inline-block; background: #C84B31; color: #F5F2EB; text-decoration: none; padding: 10px 18px; font-size: 14px; font-weight: 600;">查看活動頁面 →</a>
        </p>
        <p style="margin: 0; font-size: 13px; color: #5A5852; word-break: break-all;">活動網址：${safeUrl}</p>
        <hr style="border: none; border-top: 1px solid #D8D3C8; margin: 24px 0 14px;" />
        <p style="margin: 0; font-size: 12px; color: #5A5852;">若活動資訊後續有異動，歡迎直接回覆此信或於頁面下方回報更新。</p>
      </div>
    </div>
  `;

  const text = [
    `您好，感謝您投件分享「${title}」。`,
    '',
    '我們已完成確認並將活動刊登到「你若來台東｜臺東藝文佈告欄」，歡迎查看與分享：',
    eventUrl,
    '',
    '若活動資訊後續有異動，歡迎回覆此信聯繫我們。',
  ].join('\n');

  return resend.emails.send({
    from,
    to,
    subject: '【你若來台東】您的活動已上架！',
    html,
    text,
  });
}

/** 退回／請補件通知信（僅限後台管理員手動處理時呼叫） */
export async function sendRevisionEmail({
  to,
  title,
  note,
}: {
  to: string;
  title: string;
  note?: string | null;
}) {
  const resend = getResendClient();
  const from = process.env.RESEND_FROM_EMAIL || DEFAULT_FROM;
  const trimmedNote = note?.trim() || '目前部分活動時間、地點或介紹資訊尚待確認，歡迎補充後再次投件。';

  const safeTitle = escapeHtml(title);
  const safeNote = escapeHtml(trimmedNote).replace(/\r?\n/g, '<br />');
  const submitUrl = `${SITE_URL}/submit-event`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Noto Sans TC', sans-serif; color: #161614; background: #F5F2EB; padding: 28px 24px; line-height: 1.8;">
      <div style="max-width: 540px; margin: 0 auto; background: #FFFFFF; border: 1px solid #D8D3C8; padding: 28px;">
        <p style="margin: 0 0 12px; font-size: 13px; color: #5A5852;">你若來台東 · 臺東藝文佈告欄</p>
        <h1 style="margin: 0 0 16px; font-size: 20px; color: #161614;">活動投件資訊確認</h1>
        <p style="margin: 0 0 14px; font-size: 15px;">您好，感謝您投件「<strong>${safeTitle}</strong>」。</p>
        <p style="margin: 0 0 12px; font-size: 15px;">編輯部在確認資訊時有幾點想向您補充確認：</p>
        <div style="border-left: 3px solid #1E4D5C; background: #F5F2EB; padding: 12px 16px; margin: 0 0 20px; font-size: 14px; color: #161614;">
          ${safeNote}
        </div>
        <p style="margin: 0 0 18px; font-size: 14px; color: #5A5852;">您可以直接回覆此信補充說明，或重新填寫投稿表單：</p>
        <p style="margin: 0;">
          <a href="${escapeHtml(submitUrl)}" style="color: #1E4D5C; font-size: 14px; font-weight: 600;">前往投稿頁面 →</a>
        </p>
      </div>
    </div>
  `;

  const text = [
    `您好，感謝您投件「${title}」。`,
    '',
    '編輯部在確認資訊時有幾點想向您補充確認：',
    trimmedNote,
    '',
    `您可以直接回覆此信補充說明，或前往投稿頁面重新送出：${submitUrl}`,
  ].join('\n');

  return resend.emails.send({
    from,
    to,
    subject: '【你若來台東】活動投件資訊確認',
    html,
    text,
  });
}
