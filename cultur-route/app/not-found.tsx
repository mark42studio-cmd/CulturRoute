import { SiteMasthead } from '@/components/SiteMasthead';

export default function NotFound() {
  return (
    <main className="cr-page">
      <div className="cr-container">
        <SiteMasthead />
        <div style={{ padding: '56px 0' }}>
          <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0 }}>找不到這個頁面</h1>
          <p style={{ fontSize: 15, lineHeight: 1.9, color: '#6E6A63', margin: '12px 0 0' }}>
            頁面不存在或已移除，請回到活動列表。
          </p>
        </div>
      </div>
    </main>
  );
}
