"""Loopback-only demo server for the built React app and intelligence Lambda."""
import json
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "intelligence"))
from examples.lambda_integration import lambda_handler  # noqa: E402

HOST = "127.0.0.1:4174"


class App(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=str(ROOT / "dist"))

    def do_GET(self):
        if urlsplit(self.path).path in {"/", "/index.html", "/dashboard", "/forecast",
                                       "/family", "/profile", "/emergency", "/login", "/register"}:
            html = (ROOT / "dist/index.html").read_bytes()
            self.reply(200, html.replace(b"<head>", b'<head><meta name="local-engine">'), "text/html")
        else:
            super().do_GET()

    def reply(self, status, body, mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if (self.path != "/api/advisories" or self.headers.get("Host") != HOST
                or self.headers.get("Origin") != "http://" + HOST
                or self.headers.get_content_type() != "application/json"):
            return self.send_error(403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096:
                return self.send_error(413)
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict) or data.get("mode") not in ("demo", "live"):
                return self.send_error(400)
            response = lambda_handler({"queryStringParameters": {"format": "frontend"}, "body": data})
            self.reply(response["statusCode"], response["body"].encode())
        except (ValueError, TypeError, AttributeError):
            self.reply(400, b'{"error":"Invalid request"}')
        except Exception:
            self.reply(502, b'{"error":"Analysis unavailable"}')


if __name__ == "__main__":
    if not (ROOT / "dist/index.html").exists():
        sys.exit("Run npm run build in frontend first.")
    print("Open http://" + HOST, flush=True)
    ThreadingHTTPServer(("127.0.0.1", 4174), App).serve_forever()
