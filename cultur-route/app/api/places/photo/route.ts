import { NextRequest, NextResponse } from 'next/server';

const PHOTO_NAME_REGEX = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;

/**
 * GET /api/places/photo?name=places/.../photos/...
 * 伺服器端代理 Google Places 圖片，避免將 GOOGLE_PLACES_API_KEY 暴露給前端。
 */
export async function GET(request: NextRequest) {
  const name = request.nextUrl.searchParams.get('name') ?? '';
  if (!PHOTO_NAME_REGEX.test(name)) {
    return NextResponse.json({ error: '無效的圖片資源名稱' }, { status: 400 });
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: '未設定 Google API Key' }, { status: 500 });
  }

  try {
    const upstream = await fetch(
      `https://places.googleapis.com/v1/${name}/media?maxWidthPx=800&key=${apiKey}`
    );

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: '無法取得圖片' }, { status: upstream.status || 502 });
    }

    const contentType = upstream.headers.get('content-type') ?? 'image/jpeg';
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      },
    });
  } catch {
    return NextResponse.json({ error: '圖片載入失敗' }, { status: 500 });
  }
}
