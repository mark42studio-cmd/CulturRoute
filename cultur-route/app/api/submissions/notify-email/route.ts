import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { parseSubmissionComments } from '@/lib/eventUtils';
import { sendApprovalEmail, sendRevisionEmail } from '@/lib/resend';

function verifyAdminAuth(req: NextRequest): boolean {
  const expectedUser = process.env.ADMIN_USERNAME;
  const expectedPass = process.env.ADMIN_PASSWORD;
  if (!expectedUser || !expectedPass) return false;

  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Basic ')) return false;

  const decoded = Buffer.from(authHeader.slice('Basic '.length), 'base64').toString('utf8');
  const colonIdx = decoded.indexOf(':');
  if (colonIdx === -1) return false;

  const username = decoded.slice(0, colonIdx);
  const password = decoded.slice(colonIdx + 1);

  const safeEq = (a: string, b: string) => {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  };

  return safeEq(username, expectedUser) && safeEq(password, expectedPass);
}

/**
 * 後台管理員手動寄送審核通知信 API
 * 1. 受 proxy.ts (/api/submissions/:path*) 與本路由內雙重 Basic Auth 保護
 * 2. 僅在後台人員手動勾選「同時寄送 Email 通知投件者」並執行核准/退回時呼叫
 */
export async function POST(req: NextRequest) {
  if (!verifyAdminAuth(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: {
    submission_id?: string;
    type?: 'approved' | 'rejected';
    event_id?: string | null;
    note?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '無效的請求格式' }, { status: 400 });
  }

  const { submission_id, type, event_id, note } = body;
  if (!submission_id || (type !== 'approved' && type !== 'rejected')) {
    return NextResponse.json({ error: '缺少必要參數 submission_id 或 type' }, { status: 400 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );

  const { data: row, error: fetchErr } = await supabase
    .from('submissions')
    .select('id, title, comments')
    .eq('id', submission_id)
    .single();

  if (fetchErr || !row) {
    return NextResponse.json({ error: '找不到投件記錄' }, { status: 404 });
  }

  const parsed = parseSubmissionComments(row.comments);
  const email = parsed.contactEmail?.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ skipped: true, reason: '投件者未填寫有效聯絡信箱' });
  }

  try {
    const result =
      type === 'approved'
        ? await sendApprovalEmail({ to: email, title: row.title, eventId: event_id })
        : await sendRevisionEmail({ to: email, title: row.title, note });

    if (result.error) {
      return NextResponse.json({ error: result.error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, id: result.data?.id ?? null });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '寄信失敗';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
