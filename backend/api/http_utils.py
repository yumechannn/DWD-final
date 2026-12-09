from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler

from config import AppError


def send_cors_headers(handler: BaseHTTPRequestHandler) -> None:
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type")


def send_json(handler: BaseHTTPRequestHandler, payload: dict | list, status: int = 200) -> None:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    send_cors_headers(handler)
    handler.end_headers()
    handler.wfile.write(body)


def send_no_content(handler: BaseHTTPRequestHandler) -> None:
    handler.send_response(204)
    send_cors_headers(handler)
    handler.end_headers()


def read_json_body(handler: BaseHTTPRequestHandler) -> dict:
    length = int(handler.headers.get("Content-Length", "0"))
    raw = handler.rfile.read(length).decode("utf-8") if length > 0 else "{}"
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise AppError("Invalid JSON body", status=400) from exc
    if not isinstance(parsed, dict):
        raise AppError("JSON body must be an object", status=400)
    return parsed