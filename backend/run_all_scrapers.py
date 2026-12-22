"""
run_all_scrapers.py — CulturRoute 每日台東藝文活動整合巡檢排程

精簡保留高穩定度的官方藝文、鄉鎮公所、觀光網與地圖同步爬蟲；
已停用不穩定的社群爬蟲（Apify / Threads）與台東博覽會（taitung_expo_scraper.py）。

特性：
  1. 容錯隔離：每支爬蟲獨立執行與逾時保護（預設 15 分鐘），單一站台異常不中斷其餘站台。
  2. 新增統計：執行前後比對 Supabase events 表，統計本次實際新增活動筆數。
  3. Telegram 日報：執行完畢自動發送每日巡檢結果（成功/失敗/逾時/新增筆數）至 Telegram。

用法：
  python run_all_scrapers.py              # 全量執行並發送 Telegram 日報
  python run_all_scrapers.py --skip 5     # 跳過第 5 項（Maps_scraper.py）
  python run_all_scrapers.py --no-notify  # 執行但不發送 Telegram 通知
"""

import os
import subprocess
import sys
import time
from datetime import datetime, timezone

import requests
from dotenv import load_dotenv, find_dotenv
from gemini_utils import GEMINI_FATAL_EXIT_CODE

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
SCRAPER_TIMEOUT_SEC = 900  # 單支爬蟲最多執行 15 分鐘

load_dotenv(find_dotenv(), encoding="utf-8-sig", override=True)

SCRAPERS = [
    (1, "官方藝文站台（scraper.py）",                   "scraper.py"),
    (2, "生活美學館輪播（ttcsec_scraper.py）",          "ttcsec_scraper.py"),
    (3, "鄉鎮市公所活動（township_scraper.py）",        "township_scraper.py"),
    (4, "台東觀光旅遊網（taitung_tourism_scraper.py）", "taitung_tourism_scraper.py"),
    (5, "Google Maps 景點/美食（Maps_scraper.py）",     "Maps_scraper.py"),
]


def parse_args(args: list[str]) -> tuple[set[int], bool]:
    skip: set[int] = set()
    no_notify = "--no-notify" in args
    for i, arg in enumerate(args):
        if arg == "--skip" and i + 1 < len(args):
            for s in args[i + 1].split(","):
                if s.strip().isdigit():
                    skip.add(int(s.strip()))
    return skip, no_notify


def count_new_events_since(started_at_iso: str) -> int | None:
    """查詢自本次巡檢開始後寫入 events 表的新增筆數。"""
    supabase_url = os.getenv("SUPABASE_URL", "").strip()
    supabase_key = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
    if not supabase_url or not supabase_key:
        return None
    try:
        from supabase import create_client
        client = create_client(supabase_url, supabase_key)
        resp = (
            client.table("events")
            .select("id", count="exact")
            .gte("created_at", started_at_iso)
            .execute()
        )
        return resp.count if resp.count is not None else len(resp.data or [])
    except Exception as e:
        print(f"⚠️ 無法統計新增活動筆數：{e}")
        return None


def send_telegram_report(
    results: list[tuple[int, str, str, float]],
    total_minutes: float,
    new_events_count: int | None,
    gemini_fatal: bool = False,
) -> None:
    """發送每日巡檢結果至 Telegram。"""
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    if not bot_token or not chat_id:
        print("ℹ️ 未設定 TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID，略過 Telegram 日報發送。")
        return

    fail_count = sum(1 for _, _, status, _ in results if status in ("FAIL", "TIMEOUT"))
    header = (
        "⚠️ <b>【CulturRoute 每日藝文巡檢異常】</b>"
        if fail_count > 0
        else "✅ <b>【CulturRoute 每日藝文巡檢完成】</b>"
    )

    lines = [
        header,
        f"🕒 <b>執行時間：</b>{datetime.now().strftime('%Y-%m-%d %H:%M')}",
        f"⏱️ <b>總耗時：</b>{total_minutes:.1f} 分鐘",
    ]
    if new_events_count is not None:
        lines.append(f"🆕 <b>本次新增活動：</b>{new_events_count} 筆")
    if gemini_fatal:
        lines.append("🚨 <b>警告：</b>偵測到 Gemini API 額度或金鑰異常（HTTP 401/402/403），已提早中止 AI 爬蟲。")

    lines.append("")
    lines.append("<b>各爬蟲狀態：</b>")
    icon_map = {"OK": "✅", "FAIL": "❌", "TIMEOUT": "⏱️", "SKIP": "⏭️"}
    for num, label, status, elapsed in results:
        icon = icon_map.get(status, "❓")
        if status == "SKIP":
            lines.append(f"{icon} {num}. {label}（跳過）")
        else:
            lines.append(f"{icon} {num}. {label}（{elapsed:.0f}s）")

    text = "\n".join(lines)
    try:
        resp = requests.post(
            f"https://api.telegram.org/bot{bot_token}/sendMessage",
            json={"chat_id": chat_id, "text": text, "parse_mode": "HTML"},
            timeout=15,
        )
        if resp.ok:
            print("📨 Telegram 巡檢日報發送成功。")
        else:
            print(f"⚠️ Telegram 日報發送失敗：{resp.status_code} {resp.text}")
    except Exception as e:
        print(f"⚠️ Telegram 日報發送異常：{e}")


def run_single_scraper(script: str, extra_args: list[str] | None = None) -> tuple[str, float]:
    """在獨立子程序執行單一爬蟲並做逾時與例外隔離。"""
    t0 = time.time()
    cmd = [sys.executable, "-u", script] + (extra_args or [])
    try:
        result = subprocess.run(
            cmd,
            cwd=BACKEND_DIR,
            text=True,
            timeout=SCRAPER_TIMEOUT_SEC,
        )
        elapsed = time.time() - t0
        if result.returncode == 0:
            return "OK", elapsed
        if result.returncode == GEMINI_FATAL_EXIT_CODE:
            return "FATAL_GEMINI", elapsed
        return "FAIL", elapsed
    except subprocess.TimeoutExpired:
        return "TIMEOUT", time.time() - t0
    except Exception as e:
        print(f"   ❌ 啟動爬蟲失敗：{e}")
        return "FAIL", time.time() - t0


def main() -> None:
    skip_set, no_notify = parse_args(sys.argv[1:])
    started_at_iso = datetime.now(timezone.utc).isoformat()

    print("=" * 60)
    print("  CulturRoute 每日台東藝文活動整合巡檢")
    print(f"  啟動時間：{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    if skip_set:
        print(f"  跳過階段：{sorted(skip_set)}")
    print("=" * 60)

    results: list[tuple[int, str, str, float]] = []
    total_start = time.time()
    gemini_fatal_triggered = False

    for num, label, script in SCRAPERS:
        if num in skip_set:
            print(f"\n⏭️  [跳過] 第 {num} 項：{label}")
            results.append((num, label, "SKIP", 0.0))
            continue

        if gemini_fatal_triggered and num in (1, 2, 3, 4):
            print(f"\n⏭️  [略過] 第 {num} 項：{label}（因 Gemini API 致命錯誤已提早中止）")
            results.append((num, label, "SKIP", 0.0))
            continue

        print(f"\n▶  正在執行第 {num} 項：{label}")
        print(f"   開始時間：{datetime.now().strftime('%H:%M:%S')}")
        extra_args = ["--limit", "3"] if script == "township_scraper.py" else None
        status, elapsed = run_single_scraper(script, extra_args=extra_args)

        if status == "OK":
            print(f"   ✅ 執行完畢  耗時 {elapsed:.1f}s")
        elif status == "FATAL_GEMINI":
            print(f"   🚨 Gemini API 致命錯誤（HTTP 401/402/403），提早中止後續 AI 爬蟲  耗時 {elapsed:.1f}s")
            gemini_fatal_triggered = True
            status = "FAIL"
        elif status == "TIMEOUT":
            print(f"   ⏱️ 逾時中止（超過 {SCRAPER_TIMEOUT_SEC}s）  耗時 {elapsed:.1f}s")
        else:
            print(f"   ❌ 執行失敗  耗時 {elapsed:.1f}s")

        results.append((num, label, status, elapsed))

    total_minutes = (time.time() - total_start) / 60
    new_events_count = count_new_events_since(started_at_iso)

    print(f"\n{'=' * 60}")
    print("  巡檢結果摘要")
    print(f"{'=' * 60}")
    ok_cnt = sum(1 for _, _, s, _ in results if s == "OK")
    fail_cnt = sum(1 for _, _, s, _ in results if s in ("FAIL", "TIMEOUT"))
    skip_cnt = sum(1 for _, _, s, _ in results if s == "SKIP")
    print(f"  總耗時：{total_minutes:.1f} 分鐘")
    print(f"  成功 {ok_cnt} ／ 失敗或逾時 {fail_cnt} ／ 跳過 {skip_cnt}")
    if new_events_count is not None:
        print(f"  本次新增活動：{new_events_count} 筆")
    print(f"{'=' * 60}\n")

    if not no_notify:
        send_telegram_report(
            results,
            total_minutes,
            new_events_count,
            gemini_fatal=gemini_fatal_triggered,
        )

    sys.exit(0 if fail_cnt == 0 else 1)


if __name__ == "__main__":
    main()
