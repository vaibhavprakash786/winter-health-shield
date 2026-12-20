"""Loopback-only account and forecast server for the built React app and intelligence Lambda."""

import json
import sqlite3
import os
import sys
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "intelligence"))
sys.path.insert(0, str(ROOT.parent))
from backend.api import dispatch_outlook, dispatch_advisories
from backend.history import save_advisory, get_history
import accounts  # noqa: E402
from backend.dashboard import dashboard

PORT = int(os.environ.get("WHS_PORT", "4174"))
HOST = f"127.0.0.1:{PORT}"


class App(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=str(ROOT / "dist"))

    def do_GET(self):
        if self.headers.get("Host") != HOST:
            return self.send_error(403)
        if urlsplit(self.path).path in {
            "/",
            "/index.html",
            "/dashboard",
            "/heart-health",
            "/forecast",
            "/sunlight",
            "/wardrobe",
            "/family",
            "/profile",
            "/emergency",
            "/login",
            "/register",
        }:
            html = (ROOT / "dist/index.html").read_bytes()
            self.reply(
                200, html.replace(b"<head>", b'<head><meta name="local-engine">'), "text/html"
            )
        else:
            super().do_GET()

    def reply(self, status, body, mime="application/json", cookie=None):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if (
            self.path
            not in {
                "/api/session",
                "/api/profile",
                "/api/register",
                "/api/login",
                "/api/logout",
                "/api/advisories",
                "/api/outlook",
                "/api/history",
            }
            or self.headers.get("Host") != HOST
            or self.headers.get("Origin") != "http://" + HOST
            or self.headers.get_content_type() != "application/json"
        ):
            return self.send_error(403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096:
                return self.send_error(413)
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                return self.send_error(400)
            profile = None
            if self.path == "/api/outlook":
                city = accounts.label(data.get("city"))
                response = dispatch_outlook(city, dashboard)
                return self.reply(
                    response["statusCode"],
                    response["body"].encode()
                )
            else:
                state, cookie = accounts.request(self.path, data, self.headers.get("Cookie", ""))
                if self.path == "/api/history":
                    records = get_history(
                        accounts.DB,
                        state["session"]["email"]
                    )
                    return self.reply(
                        200,
                        json.dumps({"history": records}).encode()
                    )
                if self.path != "/api/advisories":
                    return self.reply(200, json.dumps(state).encode(), cookie=cookie)
                saved = state["profile"]
                if not saved:
                    raise accounts.AccountError(400, "Complete your profile first.")
                city = saved["city"]
                profile = {k: saved[k] for k in ("age", "conditions", "activity")}
            response = dispatch_advisories(
                city, profile, dashboard
            )

            if response["statusCode"] == 200:
                try:
                    save_advisory(
                        accounts.DB,
                        state["session"]["email"],
                        json.loads(response["body"])
                    )
                except sqlite3.Error:
                    print(
                        "Advisory history storage unavailable",
                        file=sys.stderr
                    )

            self.reply(response["statusCode"], response["body"].encode())
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            # A navigation or refresh cancelled this request.
            return
        except accounts.AccountError as exc:
            self.reply(exc.code, json.dumps({"error": str(exc)}).encode())
        except (ValueError, TypeError, AttributeError):
            self.reply(400, b'{"error":"Invalid request"}')
        except Exception:
            self.reply(502, b'{"error":"Analysis unavailable"}')


if __name__ == "__main__":
    if not (ROOT / "dist/index.html").exists():
        sys.exit("Run npm run build in frontend first.")
    if os.environ.get("WHS_TEST") == "1":
        test_store = tempfile.TemporaryDirectory()
        accounts.STORE = Path(test_store.name)
        accounts.DB = accounts.STORE / "test.sqlite3"
    accounts.initialize()
    print("Open http://" + HOST, flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), App).serve_forever()
