from __future__ import annotations

from pathlib import Path

HOST = "127.0.0.1"
PORT = 8000
BASE_DIR = Path(__file__).resolve().parent
DATA_FILE = BASE_DIR / "data.json"


class AppError(Exception):
    """業務邏輯層專用的受控例外，交由 API 層轉成對應 HTTP 狀態碼。"""

    def __init__(self, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status = status