"""HTTP API v2 and scheduled worker entry point."""

import base64
import json
import os
import time

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import BotoCoreError, ClientError

from backend import alerts, brief, personal
from backend.api import dispatch_advisories, dispatch_outlook
from backend.dashboard import dashboard
from backend.validation import AccountError, validate_profile


def reply(data, status=200):
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(data),
    }


def lookup(table, owner):
    return table.get_item(
        Key={"owner": owner, "kind": "profile"}, ConsistentRead=True
    ).get("Item", {})


def forecast(table, owner, profile):
    context = {key: profile[key] for key in ("age", "conditions", "activity")}
    response = dispatch_advisories(profile["city"], context, dashboard)
    data = json.loads(response["body"])
    if response["statusCode"] != 200:
        raise AccountError(response["statusCode"], "Live forecast unavailable.")
    meta, advisory = data["meta"], data.get("advisory")
    if advisory and meta.get("simulated") is False and meta["freshness"] == "recent":
        record = {
            "advisory_id": advisory["id"],
            "city": meta["city"],
            "title": advisory["title"],
            "level": advisory["level"],
            "start_time": advisory["start"],
            "end_time": advisory["end"],
            "recorded_at": meta["clock"],
        }
        table.put_item(
            Item={
                "owner": owner,
                "kind": "history#" + advisory["id"],
                "sort": meta["clock"],
                "record": record,
                "expires": int(time.time()) + 90 * 86400,
            }
        )
    return data


def http(event, table):
    path = event["rawPath"]
    if path == "/api/health":
        return reply({"status": "ok"})
    raw = event.get("body") or "{}"
    if len(raw) > {"/api/planner": 120000, "/api/outfit": 1400000}.get(path, 8192):
        return reply({"error": "Request too large"}, 413)
    body = json.loads(base64.b64decode(raw) if event.get("isBase64Encoded") else raw)
    if not isinstance(body, dict):
        raise TypeError
    if path == "/api/outlook":
        result = dispatch_outlook(body.get("city"), dashboard)
        return reply(json.loads(result["body"]), result["statusCode"])
    claims = (
        event["requestContext"].get("authorizer", {}).get("jwt", {}).get("claims", {})
    )
    owner, email = claims.get("sub"), claims.get("email")
    if (
        not owner
        or not email
        or claims.get("token_use") != "id"
        or str(claims.get("email_verified")).lower() != "true"
    ):
        return reply({"error": "Verified login required."}, 401)
    if path == "/api/delete":
        if body.get("confirm") != email:
            return reply({"error": "Type your account email to confirm deletion."}, 400)
        return reply(personal.erase(table, owner, claims, lookup(table, owner)))
    if (
        table.get_item(Key={"owner": owner, "kind": "closed"}, ConsistentRead=True)
        .get("Item", {})
        .get("expires", 0)
        > time.time()
    ):
        return reply({"error": "Account closed."}, 401)
    if path in ("/api/planner", "/api/outfit"):
        if body.get("accountEmail") != email:
            return reply({"error": "Account changed. Reload."}, 409)
        if path == "/api/outfit":
            return reply(personal.scan(body))
        return reply(personal.planner(table, owner, body))
    if path == "/api/history":
        rows = table.query(
            IndexName="Recent",
            KeyConditionExpression=Key("owner").eq(owner),
            ScanIndexForward=False,
            Limit=20,
        )["Items"]
        return reply(
            {"history": [r["record"] for r in rows if r["expires"] > time.time()]}
        )
    item = lookup(table, owner)
    if path in ("/api/export", "/api/deliveries") and body.get("accountEmail") != email:
        return reply({"error": "Account changed. Reload."}, 409)
    if path == "/api/export":
        return reply(personal.export(table, owner, email, item))
    if path == "/api/deliveries":
        state = "Off"
        if item.get("topic") and alerts.enabled():
            contacts = boto3.client("sns").list_subscriptions_by_topic(
                TopicArn=item["topic"]
            )["Subscriptions"]
            address = json.loads(item["profile"])["notifications"]["email"]
            state = "Unsubscribed"
            if len(contacts) == 1 and contacts[0]["Endpoint"] == address:
                state = (
                    "Confirmed"
                    if contacts[0]["SubscriptionArn"].startswith("arn:")
                    else "Awaiting email confirmation"
                )
        return reply(
            {"state": state, "dispatches": personal.dispatches(table, owner)[:20]}
        )
    if path == "/api/profile":
        if body.get("accountEmail") != email:
            return reply({"error": "Account changed. Reload."}, 409)
        validated = validate_profile(body)
        if validated["notifications"].get("automatic") and not alerts.enabled():
            return reply({"error": "Scheduled alerts are disabled."}, 400)
        item = alerts.save(table, owner, item, validated)
    profile = json.loads(item["profile"]) if item else None
    if path in ("/api/profile", "/api/session"):
        return reply(
            {
                "session": {
                    "email": email,
                    "name": profile["name"] if profile else claims.get("name", ""),
                },
                "profile": profile,
            }
        )
    if path != "/api/advisories":
        return reply({"error": "Unknown route"}, 404)
    if not profile:
        return reply({"error": "Complete your profile first."}, 400)
    data = forecast(table, owner, profile)
    brief.highlight(data)
    return reply(data)


def handler(event, context):
    table = boto3.resource("dynamodb").Table(os.environ["TABLE"])
    if event.get("schedule") or "Records" in event:
        return alerts.run(event, table, lookup, forecast)
    try:
        return http(event, table)
    except AccountError as exc:
        return reply({"error": str(exc)}, exc.code)
    except (ValueError, TypeError, AttributeError):
        return reply({"error": "Invalid input."}, 400)
    except (ClientError, BotoCoreError):
        return reply({"error": "Service temporarily unavailable."}, 503)
