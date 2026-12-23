'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { SiteMasthead } from '@/components/SiteMasthead';
import { useRouter } from 'next/navigation';
import SubmitEventFormContent from '@/components/SubmitEventFormContent';

function SubmitEventPage() {
  const router = useRouter();

  return (
    <main className="cr-page">
      <div className="cr-container" style={{ maxWidth: 740 }}>
        <SiteMasthead showSubmit={false} />
        <div style={{ paddingTop: 12 }}>
          <Link href="/" className="cr-nav-link" style={{ fontSize: 13, color: '#6E6A63' }}>
            ← 返回活動列表
          </Link>
        </div>

        {/* 刊頭 */}
        <header style={{ padding: '20px 0 28px', borderBottom: '1px solid rgba(0, 0, 0, 0.08)' }}>
          <h1
            style={{
              fontFamily: "var(--font-noto-serif-tc), 'Noto Serif TC', Georgia, serif",
              fontSize: 'clamp(28px, 4vw, 40px)',
              fontWeight: 600,
              lineHeight: 1.25,
              margin: 0,
              color: '#1E1D1A',
            }}
          >
            免費刊登你的臺東藝文活動
          </h1>
          <p style={{ fontSize: 15, color: '#6E6A63', marginTop: 12, lineHeight: 1.8 }}>
            不限官方或民間主辦，臺東的在地空間、獨立創作者與各類藝文活動都歡迎投稿。送出後經確認即刊登，免費。
          </p>
        </header>

        {/* 無厚重白框、乾淨細線表單 */}
        <section style={{ paddingTop: 32 }}>
          <SubmitEventFormContent
            onSuccess={() => router.push('/')}
            successButtonLabel="確認，返回活動列表"
          />
        </section>
      </div>
    </main>
  );
}

export default function SubmitEventPageWrapper() {
  return (
    <Suspense fallback={<div className="cr-page" />}>
      <SubmitEventPage />
    </Suspense>
  );
}
