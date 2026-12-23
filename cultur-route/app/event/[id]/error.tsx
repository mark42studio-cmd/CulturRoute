'use client';

import { useEffect } from 'react';
import { SiteMasthead } from '@/components/SiteMasthead';

export default function EventError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[EventDetailPage] Server error:', error);
  }, [error]);

  return (
    <div className="cr-detail-page">
      <div className="cr-detail-wrap">
        <SiteMasthead />
        <div style={{ padding: '56px 0' }}>
          <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0 }}>頁面載入失敗</h1>
          <p style={{ fontSize: 15, lineHeight: 1.9, color: '#6E6A63', margin: '12px 0 24px' }}>
            這個活動頁面暫時無法載入，可能是網路或資料庫的問題，請稍後再試。
          </p>
          <button type="button" onClick={reset} className="cr-plain-btn">
            重試
          </button>
        </div>
      </div>
    </div>
  );
}
