from __future__ import annotations

from http.server import ThreadingHTTPServer

from api.router import JournalAPIHandler
from config import DATA_FILE, HOST, PORT
from storage.repository import load_data


def main() -> None:
    load_data()
    server = ThreadingHTTPServer((HOST, PORT), JournalAPIHandler)
    print(f"Backend API running at http://{HOST}:{PORT}")
    print(f"Data storage file: {DATA_FILE}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.server_close()


if __name__ == "__main__":
    main()