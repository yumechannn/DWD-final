from __future__ import annotations

from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, unquote, urlparse

from api.http_utils import read_json_body, send_json, send_no_content
from config import AppError
from services import analytics_service, data_service


class JournalAPIHandler(BaseHTTPRequestHandler):
    def do_OPTIONS(self) -> None:
        send_no_content(self)

    def do_GET(self) -> None:
        self._dispatch(self._handle_get)

    def do_POST(self) -> None:
        self._dispatch(self._handle_post)

    def do_PUT(self) -> None:
        self._dispatch(self._handle_put)

    def _dispatch(self, handler_fn) -> None:
        try:
            handler_fn()
        except AppError as exc:
            send_json(self, {"error": exc.message}, status=exc.status)
        except Exception as exc:
            send_json(self, {"error": f"Internal server error: {exc}"}, status=500)

    def _handle_get(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path == "/api/summary":
            return send_json(self, data_service.get_summary())

        if path == "/api/countries":
            return send_json(self, data_service.list_countries())

        if path == "/api/journals":
            return send_json(self, data_service.list_journals())

        if path == "/api/records":
            country = qs.get("country", [None])[0]
            return send_json(self, data_service.list_records(country))

        if path == "/api/analytics/countries":
            result = analytics_service.analyze_countries(
                countries_raw=qs.get("countries", [""])[0],
                range_param=qs.get("range", ["all"])[0],
                filter_type=qs.get("type", [""])[0],
                filter_tier=qs.get("tier", [""])[0],
                filter_journal=qs.get("journal", [""])[0],
            )
            return send_json(self, result)

        if path == "/api/analytics/journals":
            result = analytics_service.analyze_journals(
                mode=qs.get("mode", ["journal"])[0],
                target=qs.get("target", [""])[0],
                range_param=qs.get("range", ["all"])[0],
                year_param=qs.get("year", ["all"])[0],
            )
            return send_json(self, result)

        raise AppError("Endpoint not found", status=404)

    def _handle_post(self) -> None:
        path = urlparse(self.path).path
        body = read_json_body(self)

        if path == "/api/countries":
            return send_json(self, data_service.create_country(body), status=201)

        if path == "/api/journals":
            return send_json(self, data_service.create_journal(body), status=201)

        if path == "/api/years":
            return send_json(self, data_service.create_year(body), status=201)

        raise AppError("Endpoint not found", status=404)

    def _handle_put(self) -> None:
        path = urlparse(self.path).path
        body = read_json_body(self)

        if path == "/api/records/bulk":
            return send_json(self, data_service.bulk_update_records(body))

        raise AppError("Endpoint not found", status=404)

    def do_DELETE(self) -> None:
        self._dispatch(self._handle_delete)

    def _handle_delete(self) -> None:
            path = urlparse(self.path).path

            if path.startswith("/api/years/"):
                raw_year = path[len("/api/years/"):].strip("/")
                if not raw_year.isdigit():
                    raise AppError("Year must be a valid integer", status=400)
                return send_json(self, data_service.delete_year(int(raw_year)))

            if path.startswith("/api/countries/"):
                raw_code = unquote(path[len("/api/countries/"):].strip("/"))
                if not raw_code:
                    raise AppError("Country code is required", status=400)
                return send_json(self, data_service.delete_country(raw_code))

            if path.startswith("/api/journals/"):
                raw_abbr = unquote(path[len("/api/journals/"):].strip("/"))
                if not raw_abbr:
                    raise AppError("Journal abbr is required", status=400)
                return send_json(self, data_service.delete_journal(raw_abbr))

            raise AppError("Endpoint not found", status=404)