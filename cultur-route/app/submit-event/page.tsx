'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SubmitEventFormContent from '@/components/SubmitEventFormContent';

function SubmitEventPage() {
  const router = useRouter();

  return (
    <main className="cr-page">
      <div className="cr-container" style={{ maxWidth: 740 }}>
        {/* 頂部導覽 */}
        <nav className="cr-nav">
          <Link href="/" style={{ color: '#1E1D1A', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
            ← 返回活動列表
          </Link>
          <span className="font-editorial-mono" style={{ fontSize: 11, letterSpacing: '0.18em', color: '#6E6A63' }}>
            OPEN SUBMISSION
          </span>
        </nav>

        {/* 刊頭 */}
        <header style={{ padding: '40px 0 28px', borderBottom: '1px solid rgba(0, 0, 0, 0.08)' }}>
          <p className="font-editorial-mono" style={{ fontSize: 11, letterSpacing: '0.2em', color: '#B85035', margin: 0 }}>
            FREE LISTING
          </p>
          <h1
            style={{
              fontFamily: "var(--font-noto-serif-tc), 'Noto Serif TC', Georgia, serif",
              fontSize: 'clamp(28px, 4vw, 40px)',
              fontWeight: 600,
              lineHeight: 1.25,
              margin: '10px 0 0',
              color: '#1E1D1A',
            }}
          >
            免費投稿你的臺東藝文活動
          </h1>
          <p style={{ fontSize: 15, color: '#6E6A63', marginTop: 12, lineHeight: 1.8 }}>
            免費收錄｜歡迎臺東在地空間、獨立創作者與各類藝文活動主辦方投稿，審核後即刊登。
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
