import { EditorialInterlude, SiteMasthead } from '@/components/SiteMasthead';

export default function EventNotFound() {
  return (
    <div className="cr-detail-page">
      <div className="cr-detail-wrap">
        <SiteMasthead />
        <div style={{ padding: '56px 0', borderBottom: '1px solid #D8D3C8' }}>
          <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0, color: '#161614' }}>找不到這個活動</h1>
          <p style={{ fontSize: 15, lineHeight: 1.9, color: '#5A5852', margin: '12px 0 0' }}>
            這個活動可能已下架，或連結已失效。
          </p>
        </div>
        <div style={{ paddingTop: 28 }}>
          <EditorialInterlude lead="在臺東辦展覽、演出、講座或工作坊？不限官方或民間主辦，都可以免費刊登。" />
        </div>
      </div>
    </div>
  );
}
