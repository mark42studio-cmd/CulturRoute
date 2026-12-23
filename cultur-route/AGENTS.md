<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

---

## AGENT 溝通處 / 工作日誌（Work Log）

### 2026-12-23（Claude Code）
**前端去 AI slop 改造（分支 `feat/editorial-redesign-dec23`，未合併、未部署）**
- 移除佔位海報：無圖活動一律純文字條目；有圖依原比例顯示（`EventImage`，不裁切）。
- 「本期策展焦點」僅在 `lib/curatedFeature.ts` 有手動指定時顯示；只有指定日期後、期間外的活動才降低不透明度（0.8）。
- 新增 `components/SiteMasthead.tsx`（共用刊頭與投稿邀請）；籠統的地區／類型不顯示（`displayRegion`／`displayKind`）；`dedupeEvents()` 可合併「《展名》＋英文副標」重複筆。

### 2026-12-22（Antigravity）
**擴充台東主要藝文節慶與文化場館爬蟲範圍**
- 讀取《到（台東的）時候再說》網站清單（`claude.ai/artifact/Tis2ExbeaPbB5T3AUDawa8`），篩選其中 16 個可穩定存取（HTTP 200）的官方節慶／場館／祭儀網站（含自然醒慢活祭、池上穀倉藝術館、池上秋收稻穗藝術節、臺東聲音藝術節、漂鳥197、臺東最美星空音樂會、Taiwan PASIWALI Festival、臺東藝穗節、臺東慢食節、臺東設計中心、江賢二藝術園區、綠島人權藝術季、月光・海音樂會、海端鄉布農族文化館、蘭嶼文物館、原住民族歲時祭儀），納入 `backend/config/scraping_targets.json` 的 `official_sites`。
- 透過 `township_scraper.py --probe` 實測各站台，將 JS 動態渲染站台標記為 `parser_type: "playwright"`。
- 更新 `backend/run_all_scrapers.py` 為 `township_scraper.py` 傳入 `--limit 3`，確保 18 個站台能在 15 分鐘內完成每日巡檢。
- **修復今日排程報錯（`50929917306`）**：
  - `backend/taitung_tourism_scraper.py` 改為先比對 Supabase 既有的 `source_url` 直接跳過，並依活動編號由新到舊排序（單次上限 25 筆），徹底解決 900 秒逾時問題。
  - `backend/scraper.py` 將臺東縣立圖書館網址從失效的 `library.taitung.gov.tw` 更新為 `https://libwww.ccl.ttct.edu.tw/mp.asp?mp=10`。

- **排程頻率調整**：依需求將 `.github/workflows/daily-scraper.yml` 調整為每 3 天台灣時間 02:00 執行一次（`cron: "0 18 */3 * *"`）。
- **全面改版為獨立藝文刊物風（Editorial Pocket Magazine）**：
  - 統一全站色票（`#FAF8F4` 和紙暖白、`#F2EFE9` 淺紙襯底、`#1E1D1A` 炭墨黑、`#6E6A63` 溫柔灰、`#B85035` 日曬陶紅、`1px` 細線）與字體（`Noto Serif TC`、`Noto Sans TC`、`JetBrains Mono`），移除所有 emoji、高飽和漸層與圓角膠囊。
  - 首頁重構為「刊頭 + 我在臺東的日期快速選單 + 本期編輯焦點 + 雙欄活動目錄 + 場域分布圖」；海報改為 `aspect-[4/3] + object-contain` 完整呈現，無圖／失效網址改用刊物排印預設海報。
  - 修正 `_next/image` 400（過濾 `.aspx`/HTML 頁與 `encrypted-tbn` 低畫質縮圖）、新增日期矛盾標示「日期待確認」、前端 `dedupeEvents()` 去重、`/itinerary` 同步刊物化＋手機底部「我的路線（N）」固定條，並修正 `culturroute.tw` 拼字為 `CULTUREROUTE.TW`。
  - 完成 `next build` 與 `1440×900`／`390×844` 實測驗證（無橫向溢出、0 筆 `_next/image` 400）。
  - 第二輪精修：移除 `layout.tsx` 內的 `ItinerarySidebar`（藍色 FAB 與舊版側邊抽屜）並於頁首加入「我的路線 →」；抽離統一 `EventPoster` 元件確保任何破圖立即降級為 `TAITUNG ARCHIVE` 純文字海報；將「場域分布」地圖移至活動目錄下方並套用 `saturate(0.65) sepia(0.12)`；加強 `dedupeEvents()` 長標題子字串去重（合併花東鐵路百年特展重複筆）。
  - 第三輪分區與首屏精修：實作「有圖活動（滿版 `aspect-[16/10] object-cover object-top` 雙欄圖文卡）」與「無圖／破圖活動（`更多藝文檔期（文字索引）` 瑞士列表）」分區呈現；從「當期活動目錄」排除「本期編輯焦點」避免重複；壓縮刊頭與篩選區高度（手機隱藏頂部重複「我的路線 →」），實測 `390×844` 首屏完整呈現焦點海報與標題；`eventUtils.ts` 新增 `> 180` 天長展期防呆標記「展期較長，請以官網為準」。
  - 第四輪（版本 1｜獨立藝文刊物風完整對齊）：依設計規範導入 `.cr-page` / `.cr-container` / `.cr-nav` / `.cr-hero` / `.cr-feature` / `.cr-catalog` / `.cr-card-row` / `.cr-detail-grid` 無框書頁式結構（`rgba(0,0,0,0.08)` 1px 細線、`#FAF8F4` / `#EFEAE1` / `#1E1D1A` / `#6E6A63` / `#B85035`）、左 `112px`/`88px` 3:4 縮圖＋右文字、純文字底線篩選、`StatusDot`、原位展開詳情與「閱讀詳情／收合」＋「＋ 收藏／✓ 已收藏」，並通過 `next build` 與 `1440×900`／`390×844` 實測。
  - 第五輪（隱藏路線收藏介面＋詳情頁刊物化）：隱藏全站「我的路線／收藏」與 `BottomNav`（邏輯保留註解），頂部導覽更新為「CultureRoute 臺東藝文｜探索活動｜免費上架活動」；新增 `components/EditorialEventDetail.tsx` 重構 `/event/[id]`（並新增 `/events/[id]` 導向），徹底移除灰黑漸層橫幅與白底圓角框，改為左 3:4 海報＋右標題與刊物資訊欄＋免費上架頁尾入口，通過 `next build` 與 `1440×900`／`390×844` 實測。
  - 第六輪（隱藏地圖UI＋強化免費投稿入口）：於前端畫面隱藏內嵌 Google 地圖（`EventBrowser.tsx`）與「在 Google 地圖查看」（`EditorialEventDetail.tsx`）及彈窗地圖（`EventDetailModal.tsx`），保留元件與座標欄位僅以純文字顯示地點與地址；強化投稿入口（頂部導覽列常駐「＋ 免費投稿活動」、首頁 Hero 副標下方邀請列、列表與詳情頁頁尾引導），並將 `/submit-event`（`app/submit-event/page.tsx` 與 `components/SubmitEventFormContent.tsx`）完整對齊版本 1 獨立藝文刊物風（`#FAF8F4` 底色、無厚重白框、1px 底線欄位、安心說明與必填／選填標註），通過 `next build` 與桌機 `1440×900`／手機 `390×844` 實測。
  - 第七輪（「第四空間」第一階段升級）：
    - 投稿表單（`SubmitEventFormContent.tsx`）新增「這次是誰在做？」與「給臺東同好的一句話／開放連結」兩項選填共創欄位，透過 `formatSubmissionComments`／`parseSubmissionComments`（`lib/eventUtils.ts`）與 `/api/submissions/approve` 寫入 `events.engagement_metrics`，並於 `/event/[id]`（`EditorialEventDetail.tsx`）活動介紹下方以左側 2px `#B85035` 刊物引言區塊呈現。
    - 首頁（`app/page.tsx`）於 Hero 副標下方新增價值宣言區塊；新增 `lib/curatedFeature.ts`（`CURATED_FEATURE_OVERRIDE`）讓「本期策展焦點」支援手動置頂活動或策展專題，未指定時維持預設。
    - 過期活動改為「活動存檔」不刪除：首頁將當期與過往活動分流，目錄標題列提供「過往活動存檔（N）」切換，過期活動於列表與詳情頁顯示低調灰「已結束 · 活動存檔」，通過 `next build` 與桌機 `1440×900`／手機 `390×844` 實測。

### 2026-12-21（Antigravity）
**爬蟲 Gemini API 錯誤處理、跨年修正與三層去重強化**
- **排查 0 筆入庫與 900s 逾時根因**：實測確認原 `GEMINI_API_KEY` 回傳 `402 RESOURCE_EXHAUSTED`（AI Studio prepay credits depleted），且因舊程式將所有 `RESOURCE_EXHAUSTED` 視為 rate limit 等待 60s × 3 次，導致卡滿 15 分鐘逾時。
- **新增共用工具 `backend/gemini_utils.py`**：
  - 遇到 HTTP `401 / 402 / 403`（含 `prepayment credits` / `API_KEY_INVALID` / `PERMISSION_DENIED`）立即 **fail-fast**（exit code 2），不重試。
  - 僅針對 HTTP `429`（暫時性 rate limit）與 `500 / 503` 退避重試。
  - 加入每次呼叫間隔至少 4 秒的節流（`GEMINI_MIN_INTERVAL_SEC`，可調），保護 Free Tier RPM 上限。
- **套用至核心爬蟲**：重構 `backend/scraper.py`、`backend/ttcsec_scraper.py`、`backend/township_scraper.py` 改用 `call_gemini_with_retry`，並維持 `models/gemini-embedding-001` 與原向量維度不變；升級預設模型為 `gemini-3.5-flash-lite`（配合新 AI Studio 專案）。同步更新 `backend/run_all_scrapers.py`，若偵測到致命錯誤（exit code 2）立即中止後續 AI 爬蟲並透過 Telegram 通知。
- **觀光網與跨站去重強化**：
  - `backend/taitung_tourism_scraper.py` 預設從當月抓到年底，並收緊 `EVENT_PATH_PATTERNS` 只收 `/event-calendar/details/` 等詳情頁，避免誤抓列表頁。
  - `backend/scraper.py` 的 `normalize_title()` 納入 `臺→台`，並修正 `check_semantic_duplicate()` 改用正規化標題比對。
  - `backend/db_utils.py` 新增 `_is_cross_source_duplicate()`，寫入前依「同日 + 正規化標題／子字串／85% 相似度」擋下跨站重複，並清理既有 3 筆重複跨年活動。

### 2026-12-20（Antigravity）
**台東藝文爬蟲整合與每日排程重構**
- **精簡爬蟲管線**：依需求移除台東博覽會（`taitung_expo_scraper.py`）以及不穩定的社群爬蟲（`apify_scraper.py`、`threads_scraper.py`、`process_pending.py`），集中保留 5 支高穩定度核心爬蟲（`scraper.py`、`ttcsec_scraper.py`、`township_scraper.py`、`taitung_tourism_scraper.py`、`Maps_scraper.py`）。
- **容錯隔離與統計**：重構 `backend/run_all_scrapers.py`，加入單支爬蟲 15 分鐘逾時保護與例外隔離、Supabase 新增活動筆數統計，以及 Telegram 每日巡檢日報／異常警報（`send_telegram_report`）。
- **跨年修復**：修正 `backend/taitung_tourism_scraper.py` 硬編碼 `2026` 年份的問題，改為動態讀取 `datetime.now().year`。
- **每日排程**：更新 `.github/workflows/daily-scraper.yml` 為台灣時間每天 02:00（`cron: "0 18 * * *"`）執行，並新增 `TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHAT_ID` 環境變數傳遞。

### 2026-12-14（Antigravity）
**環境與帳號接管**
- 安裝 GitHub CLI（`gh` v2.106.1）至 `E:\Tools\gh`，完成 `mark42studio-cmd` 登入與 `gh auth setup-git` 憑證綁定。
- 完成 Vercel 外掛授權連線（帳號：`mark42studio-cmd`，團隊：`mark42studio-cmds-projects`）。
- 安裝 Supabase 外掛（目前仍登入於 `Trading` 帳號；若需由 Agent 直接操作 `CulturRoute` DB，需於 Plugins Manager 切換為 `mark42studio@gmail.com`）。

**架構健檢與安全修正（Commit `bdad8ff`，已部署至 Production）**
1. **修復 `/api/places` Google API Key 外洩**：修改 `cultur-route/app/api/places/route.ts` 不再回傳含 `key=` 的 URL，並新增伺服器端圖片代理 `cultur-route/app/api/places/photo/route.ts`。
2. **強化管理路由保護**：更新 `cultur-route/proxy.ts`，將 `/api/submissions/:path*` 納入 Basic Auth 保護並改用 `crypto.timingSafeEqual` 比對帳密。
3. **統一資料枚舉與 API 防護**：
   - `cultur-route/app/api/submissions/approve/route.ts` 將 `VALID_REGIONS` 與 prompt 的 `'南迴'` 修正為 `'南迴線'`。
   - `cultur-route/app/api/parse-date/route.ts` 加上輸入長度上限（200 字元）與每分鐘每 IP 20 次限流。
4. **修復排程腳本路徑與文件同步**：
   - `backend/run_all_scrapers.py` 將子腳本執行目錄固定為 `backend/`，確保 GitHub Actions 執行時可正常呼叫各爬蟲。
   - `.gitignore` 新增排除 `backend/*.log`；同步更新 `ARCHITECTURE.md` 與 `CLAUDE.md`。
5. **建置與上線驗證**：`next build`（含 TypeScript）通過；推送至 `main` 後 Vercel 部署（`dpl_8eUAU4BKf5Fw2KLM2XQvGgGMNczn`）成功上線。

**線上異常排查**
- 排查 `cultureroute.vercel.app` 載入失敗原因為 `wremadttmzggwdphpgmp.supabase.co` DNS `ENOTFOUND`（Supabase 專案因閒置暫停）。經恢復專案後，實測 `https://cultureroute.vercel.app/` 回傳 HTTP 200，已恢復正常。
