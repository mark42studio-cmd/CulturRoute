/**
 * 本期策展焦點手動置頂設定
 *
 * 預設為 null（自動挑選當期具合法海報的焦點活動）。
 * 之後若要手動置頂每月主題、空間短訪或線下小聚，可填入以下任一設定：
 * 1. pinnedEventId: 指定某筆活動的 Supabase UUID，將該活動置頂為本期策展焦點
 * 2. customFeature: 直接撰寫策展專題卡片（標題、摘要、海報連結與前往網址）
 */
export interface CuratedFeatureOverride {
  pinnedEventId?: string;
  customFeature?: {
    eyebrow?: string;
    statusLabel?: string;
    title: string;
    shortTitle?: string;
    meta: string;
    summary: string;
    imageUrl?: string | null;
    href?: string;
    linkLabel?: string;
  };
}

export const CURATED_FEATURE_OVERRIDE: CuratedFeatureOverride | null = null;
