"""
gemini_utils.py — 共用 Gemini API 呼叫節流、暫時性限流重試與致命錯誤 fail-fast 工具。

設計原則：
  1. Free Tier RPM 節流：相鄰兩次 Gemini API 呼叫之間至少間隔 GEMINI_MIN_INTERVAL_SEC（預設 4.0 秒）。
  2. Fail-fast：遇到 HTTP 401 / 402 / 403（金鑰無效、權限不足、Prepay 額度歸零）時，
     不進行任何重試，立即印出明確錯誤並以 exit code 2 中止，避免浪費排程時間。
  3. 僅針對 HTTP 429（暫時性 rate limit）與 500/503 暫時性伺服器錯誤進行退避重試。
"""

import os
import sys
import time
from typing import Callable, TypeVar

T = TypeVar("T")

GEMINI_FATAL_EXIT_CODE = 2
_DEFAULT_MIN_INTERVAL = float(os.getenv("GEMINI_MIN_INTERVAL_SEC", "4.0"))
_last_call_ts: float = 0.0

_FATAL_MARKERS = (
    "402",
    "401",
    "403",
    "prepayment credits",
    "credits are depleted",
    "API_KEY_INVALID",
    "PERMISSION_DENIED",
    "UNAUTHENTICATED",
)


def throttle(min_interval_sec: float = _DEFAULT_MIN_INTERVAL) -> None:
    """確保相鄰 Gemini API 請求保持適當間隔，降低觸發 Free Tier RPM 上限的機率。"""
    global _last_call_ts
    if min_interval_sec <= 0:
        return
    now = time.monotonic()
    elapsed = now - _last_call_ts
    if _last_call_ts > 0 and elapsed < min_interval_sec:
        time.sleep(min_interval_sec - elapsed)
    _last_call_ts = time.monotonic()


def is_fatal_gemini_error(err: str) -> bool:
    """判斷是否為不可重試的計費／權限致命錯誤（HTTP 401 / 402 / 403）。"""
    lower = err.lower()
    return any(marker.lower() in lower for marker in _FATAL_MARKERS)


def is_rate_limit_error(err: str) -> bool:
    """僅針對 HTTP 429 暫時性頻率限制回傳 True（排除 402 額度歸零）。"""
    if is_fatal_gemini_error(err):
        return False
    upper = err.upper()
    return "429" in err or "TOO_MANY_REQUESTS" in upper or "RESOURCE_EXHAUSTED" in upper


def is_transient_server_error(err: str) -> bool:
    """判斷是否為 Gemini 暫時性伺服器錯誤（500 / 503）。"""
    upper = err.upper()
    return any(code in upper for code in ("500", "503", "INTERNAL", "UNAVAILABLE"))


def call_gemini_with_retry(
    fn: Callable[[], T],
    *,
    label: str = "Gemini",
    max_retries: int = 3,
    rate_limit_wait: int = 60,
) -> T | None:
    """
    執行 Gemini API 呼叫，內建節流、429/5xx 重試與 401/402/403 fail-fast。
    遇到其他可預期之單筆解析失敗時回傳 None，由呼叫端決定是否略過該筆。
    """
    for attempt in range(max_retries):
        try:
            throttle()
            return fn()
        except Exception as e:
            err = str(e)
            if is_fatal_gemini_error(err):
                print(
                    f"\n🚨 [{label}] 偵測到 Gemini API 致命錯誤（HTTP 401/402/403，不重試立即中止）：\n"
                    f"   {err}\n"
                    f"   請檢查 GEMINI_API_KEY 是否有效或 AI Studio 額度／計費狀態。",
                    flush=True,
                )
                sys.exit(GEMINI_FATAL_EXIT_CODE)

            if is_rate_limit_error(err):
                print(
                    f"⏳ [{label}] 觸發 HTTP 429 頻率限制，等待 {rate_limit_wait}s 後重試... "
                    f"({attempt + 1}/{max_retries})",
                    flush=True,
                )
                time.sleep(rate_limit_wait)
            elif is_transient_server_error(err):
                wait = 5 * (2 ** attempt)
                print(
                    f"⏳ [{label}] 暫時性伺服器錯誤，{wait}s 後重試... "
                    f"({attempt + 1}/{max_retries})",
                    flush=True,
                )
                time.sleep(wait)
            else:
                print(f"⚠️ [{label}] 呼叫失敗（略過此筆）：{e}", flush=True)
                return None
    return None
