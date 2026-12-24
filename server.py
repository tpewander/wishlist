#!/usr/bin/env python3
"""Local preview server with direct HTML save support for Gift Wishlist."""

import http.server
import json
import pathlib
import socketserver

PORT = 8765
ROOT = pathlib.Path(__file__).resolve().parent
INDEX_PATH = ROOT / "index.html"


class WishlistHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if self.path != "/__save_html":
            self.send_error(404, "Not Found")
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))
            html = payload.get("html", "")
            if not isinstance(html, str) or "<html" not in html.lower():
                raise ValueError("Invalid HTML payload")

            INDEX_PATH.write_text(html, encoding="utf-8")

            body = json.dumps({"ok": True, "path": str(INDEX_PATH)}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as exc:
            body = json.dumps({"ok": False, "error": str(exc)}).encode("utf-8")
            self.send_response(400)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ReusableTCPServer(("127.0.0.1", PORT), WishlistHandler) as httpd:
        print(f"Serving Gift Wishlist at http://127.0.0.1:{PORT}/ (inline save enabled)", flush=True)
        httpd.serve_forever()
