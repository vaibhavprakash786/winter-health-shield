"""Loopback-only demo server for the built React app and intelligence Lambda."""

import json
import sys
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "intelligence"))
from examples.lambda_integration import lambda_handler  # noqa: E402
from winter_heart_shield import to_frontend_dashboard  # noqa: E402
from winter_heart_shield.models.response import AnalysisResult  # noqa: E402


def dashboard(body):
    """Enrich only the local UI contract, using one analysis for both series."""
    response = lambda_handler({"body": body})
    if response["statusCode"] != 200:
        return response
    result = AnalysisResult.model_validate_json(response["body"])
    activity = (body.get("profile") or {}).get("activity", "No preference")
    payload = to_frontend_dashboard(result, activity=activity)
    payload["meta"]["simulated"] = result.mode.value == "demo"
    particles = {p.valid_at: p.pollutants.pm25 for p in result.forecast.hourly_air_quality}
    windows = [
        {"start": w.window_start.isoformat(), "end": w.window_end.isoformat()}
        for w in result.advisories.active + result.advisories.upcoming
        if w.priority.value != "routine"
    ]
    for day in payload.get("forecast", []):
        day["windows"] = windows
        for hour in day.get("hourly", []):
            pm = particles.get(datetime.fromisoformat(hour["at"]))
            if pm is not None:
                hour["pm25"] = pm
    return {"statusCode": 200, "body": json.dumps(payload, ensure_ascii=False)}


HOST = "127.0.0.1:4174"


class App(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=str(ROOT / "dist"))

    def do_GET(self):
        if urlsplit(self.path).path in {
            "/",
            "/index.html",
            "/dashboard",
            "/forecast",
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

    def reply(self, status, body, mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if (
            self.path != "/api/advisories"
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
            if not isinstance(data, dict) or data.get("mode") not in ("demo", "live"):
                return self.send_error(400)
            response = dashboard(data)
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
