"""Public static SPA gateway for API Gateway HTTP API (v2).

Serves the compiled React bundle from ./web without forcing Cognito login.
API routes (/api/health, /api/outlook, /api/{action}) are routed directly
by API Gateway to the backend Lambda, with a Cognito JWT authorizer enforcing
authentication on protected routes.
"""

import base64
import mimetypes
from pathlib import Path

WEB_ROOT = (Path(__file__).parent / "web").resolve()

SECURITY_HEADERS = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
}


def _reply(status_code: int, body: str = "", *, is_base64: bool = False, **headers: str) -> dict:
    return {
        "statusCode": status_code,
        "body": body,
        "isBase64Encoded": is_base64,
        "headers": {**SECURITY_HEADERS, **headers},
    }


def handler(event: dict, context: object = None) -> dict:
    path = event.get("rawPath") or "/"
    method = ((event.get("requestContext") or {}).get("http") or {}).get("method", "GET")

    if path == "/welcome" and method == "GET":
        return _reply(302, location="/", **{"cache-control": "no-store"})

    if path.startswith("/api/"):
        return _reply(
            404,
            '{"error":"Not found"}',
            **{"content-type": "application/json", "cache-control": "no-store"},
        )

    if method not in ("GET", "HEAD"):
        return _reply(405, "Method not allowed", **{"cache-control": "no-store"})

    rel = path.lstrip("/")
    candidate = (WEB_ROOT / rel).resolve() if rel else (WEB_ROOT / "index.html")
    if not candidate.is_relative_to(WEB_ROOT):
        return _reply(404, "Not found", **{"cache-control": "no-store"})

    if not candidate.is_file():
        if candidate.suffix:
            return _reply(404, "Not found", **{"cache-control": "no-store"})
        candidate = WEB_ROOT / "index.html"

    is_html = candidate.name == "index.html"
    content_type = mimetypes.guess_type(str(candidate))[0] or "application/octet-stream"
    if content_type.startswith("text/") or content_type in ("application/javascript", "application/json"):
        content_type = f"{content_type}; charset=utf-8"

    cache_control = (
        "no-cache, no-store, must-revalidate"
        if is_html
        else "public, max-age=31536000, immutable"
    )
    if method == "HEAD":
        return _reply(200, "", **{"content-type": content_type, "cache-control": cache_control})

    data = candidate.read_bytes()
    return _reply(
        200,
        base64.b64encode(data).decode("ascii"),
        is_base64=True,
        **{"content-type": content_type, "cache-control": cache_control},
    )
