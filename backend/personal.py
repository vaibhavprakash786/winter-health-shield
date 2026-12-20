"""Private, versioned planner backups and consent-based clothing suggestions."""

import base64
import json
import os
import re
from datetime import date, datetime
from uuid import uuid4

import boto3
from botocore.exceptions import ClientError

from backend.validation import AccountError


def require(ok):
    if not ok:
        raise AccountError(400, "Invalid planner entry or photo.")


def label(value):
    require(isinstance(value, str) and 0 < len(value.strip()) <= 500)


def clock(value):
    require(re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value))


def identifier(value):
    require(re.fullmatch("[a-z0-9-]{1,96}", value) and value != "constructor")


def check_entries(rows, fields):
    require(isinstance(rows, list) and len(rows) <= 300)
    seen = set()
    for row in rows:
        require(isinstance(row, dict) and set(row) <= set(fields.split()))
        identifier(row["id"])
        require(row["id"] not in seen)
        seen.add(row["id"])
        if "notes" in row:
            label(row["notes"])


def validate(snapshot):
    require(set(snapshot) == {"day", "readings", "medications", "prefs", "done"})
    date.fromisoformat(snapshot["day"])
    check_entries(snapshot["readings"], "id systolic diastolic pulse date time")
    for row in snapshot["readings"]:
        date.fromisoformat(row["date"])
        clock(row["time"])
        for key, low, high in [
            ("systolic", 50, 260),
            ("diastolic", 30, 160),
            ("pulse", 30, 220),
        ]:
            if key == "pulse" and key not in row:
                continue
            require(type(row[key]) is int and low <= row[key] <= high)
        require(row["diastolic"] < row["systolic"])
    check_entries(
        snapshot["medications"], "id name schedule reminderTime notes takenToday"
    )
    for row in snapshot["medications"]:
        label(row["name"])
        label(row["schedule"])
        clock(row["reminderTime"])
        require(type(row["takenToday"]) is bool)
    prefs = snapshot["prefs"]
    require(set(prefs) == {"disabledIds", "timeOverrides", "customActivities"})
    require(isinstance(prefs["disabledIds"], list))
    for key in prefs["disabledIds"]:
        identifier(key)
    for key, value in prefs["timeOverrides"].items():
        identifier(key)
        clock(value)
    check_entries(
        prefs["customActivities"],
        "id title period time description enabled optional custom",
    )
    for row in prefs["customActivities"]:
        require(
            row["id"].startswith("custom-")
            and row["period"] in ("Morning", "Afternoon", "Evening")
        )
        require(all(row[k] is True for k in ("enabled", "optional", "custom")))
        label(row["title"])
        clock(row["time"])
        if "description" in row:
            label(row["description"])
    for key, row in snapshot["done"].items():
        identifier(key)
        require(set(row) == {"activityId", "completedAt"} and row["activityId"] == key)
        datetime.fromisoformat(row["completedAt"])


def planner(table, owner, body):
    key = {"owner": owner, "kind": "planner"}
    if "snapshot" not in body:
        item = table.get_item(Key=key, ConsistentRead=True).get("Item", {})
        return {
            "revision": item.get("revision"),
            "snapshot": json.loads(item.get("data", "null")),
        }
    version = body.get("revision")
    condition = {
        "ConditionExpression": "attribute_not_exists(#rev)",
        "ExpressionAttributeNames": {"#rev": "revision"},
    }
    if version:
        require(isinstance(version, str))
        condition.update(
            ConditionExpression="#rev = :previous",
            ExpressionAttributeValues={":previous": version},
        )
    try:
        if body["snapshot"] is None:
            table.delete_item(Key=key, **condition)
            return {"revision": None}
        try:
            validate(body["snapshot"])
        except (KeyError, TypeError, ValueError, AttributeError) as exc:
            raise AccountError(400, "Check your planner entries.") from exc
        revision = uuid4().hex
        table.put_item(
            Item=dict(
                **key,
                revision=revision,
                data=json.dumps(body["snapshot"], ensure_ascii=False),
            ),
            **condition,
        )
        return {"revision": revision}
    except ClientError as exc:
        if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise AccountError(
                409, "Another device changed your backup. Restore it before saving."
            ) from exc
        raise


GARMENTS = {
    name.lower(): name
    for name in (
        "T-shirt",
        "Shirt",
        "Sweater",
        "Sweatshirt",
        "Hoodie",
        "Jacket",
        "Coat",
        "Trousers",
        "Cap",
        "Scarf",
        "Gloves",
        "Socks",
        "Shoes",
    )
}
GARMENTS.update(pants="Trousers", glove="Gloves", shoe="Shoes", sock="Socks")


def scan(body):
    if os.getenv("SCANS") != "true" or body.get("consent") is not True:
        raise AccountError(403, "Photo analysis unavailable or permission missing.")
    image = base64.b64decode(body.get("jpeg", ""), validate=True)
    require(image.startswith(bytes.fromhex("ffd8ff")) and len(image) <= 1000000)
    response = boto3.client("rekognition").detect_labels(
        Image={"Bytes": image}, MaxLabels=50, MinConfidence=75
    )
    found = {}
    for item in response["Labels"]:
        garment = GARMENTS.get(item["Name"].lower())
        if garment:
            found[garment] = max(found.get(garment, 0), item["Confidence"] / 100)
    return {
        "source": "model",
        "detections": [{"garment": k, "confidence": v} for k, v in found.items()],
    }


def records(table, owner, prefix=""):
    from boto3.dynamodb.conditions import Key

    query = Key("owner").eq(owner)
    if prefix:
        query &= Key("kind").begins_with(prefix)
    args = {"KeyConditionExpression": query, "ConsistentRead": True}
    while True:
        page = table.query(**args)
        yield from page["Items"]
        if "LastEvaluatedKey" not in page:
            break
        args["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def dispatches(table, owner):
    import time

    result = [
        {
            "at": int(row["expires"]) - 30 * 86400,
            "status": "Unconfirmed"
            if row["delivery"] == "pending"
            else "Accepted by SNS",
        }
        for row in records(table, owner, "send#")
        if row.get("delivery") and row.get("expires", 0) > time.time()
    ]
    return sorted(result, key=lambda row: row["at"], reverse=True)


def export(table, owner, email, item):
    import time

    return {
        "email": email,
        "profile": json.loads(item.get("profile", "null")),
        "planner": planner(table, owner, {})["snapshot"],
        "dispatches": dispatches(table, owner),
        "history": [
            row["record"]
            for row in records(table, owner, "history#")
            if row["expires"] > time.time()
        ],
    }


def erase(table, owner, claims, item):
    import time

    if time.time() - int(claims.get("auth_time", 0)) > 300:
        raise AccountError(
            403, "Sign out and log back in within five minutes before deleting."
        )
    table.put_item(
        Item={"owner": owner, "kind": "closed", "expires": int(time.time()) + 3600}
    )
    if item.get("topic"):
        boto3.client("sns").delete_topic(TopicArn=item["topic"])
    with table.batch_writer() as batch:
        for row in records(table, owner):
            if row["kind"] == "closed":
                continue
            batch.delete_item(Key={"owner": owner, "kind": row["kind"]})
    try:
        boto3.client("cognito-idp").admin_delete_user(
            UserPoolId=os.environ["POOL"], Username=claims["cognito:username"]
        )
    except ClientError as error:
        if error.response["Error"]["Code"] != "UserNotFoundException":
            raise
    return {"deleted": True}
