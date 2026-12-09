from __future__ import annotations

import json
import threading
from contextlib import contextmanager
from typing import Iterator

from config import DATA_FILE
from storage.seed_data import create_seed_data

_FILE_LOCK = threading.Lock()


def _read_unsafe() -> dict:
    if not DATA_FILE.exists():
        seed = create_seed_data()
        _write_unsafe(seed)
        return seed
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    data.setdefault("journal_totals", [])
    if "years" not in data:
        data["years"] = sorted(
            {int(r["year"]) for r in data.get("records", [])}
            | {int(t["year"]) for t in data.get("journal_totals", [])}
        )
    return data


def _write_unsafe(data: dict) -> None:
    DATA_FILE.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def load_data() -> dict:
    """唯讀載入資料（自動確保首次啟動時建立 data.json）。"""
    with _FILE_LOCK:
        return _read_unsafe()


@contextmanager
def edit_data() -> Iterator[dict]:
    """提供讀寫交易鎖：區塊正常結束自動寫回，若拋出例外則不寫入。"""
    with _FILE_LOCK:
        data = _read_unsafe()
        yield data
        _write_unsafe(data)