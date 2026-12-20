"""Opt-in scheduled checks. No contacts or health fields in queue messages."""

import json
import os
import time
from datetime import datetime
from uuid import uuid4

import boto3
from botocore.exceptions import ClientError


def enabled():
    return os.environ.get("ALERTS") == "true"


def save(table, owner, old, profile):
    prefs = profile["notifications"]
    address = prefs.get("email") if enabled() and prefs.get("automatic") else None
    previous = json.loads(old["profile"])["notifications"] if old else {}
    previous_topic = old.get("topic")
    topic = previous_topic if address and previous.get("email") == address else None
    revision = uuid4().hex
    sns = boto3.client("sns") if address or previous_topic else None
    if address and not topic:
        topic = sns.create_topic(Name=os.environ["PREFIX"] + revision)["TopicArn"]
    item = {
        "owner": owner,
        "kind": "profile",
        "revision": revision,
        "profile": json.dumps(profile),
        "updated": int(time.time()),
    }
    if topic:
        item["topic"] = topic
    try:
        table.put_item(
            Item=item,
            ExpressionAttributeNames=(
                {"#rev": "revision"} if old else {"#pk": "owner"}
            ),
            ConditionExpression=("#rev = :old" if old else "attribute_not_exists(#pk)"),
            **({"ExpressionAttributeValues": {":old": old["revision"]}} if old else {}),
        )
    except ClientError:
        if topic and topic != previous_topic:
            sns.delete_topic(TopicArn=topic)
        raise
    if previous_topic and topic != previous_topic:
        sns.delete_topic(TopicArn=previous_topic)
    if topic and topic != previous_topic:
        try:
            sns.subscribe(TopicArn=topic, Protocol="email", Endpoint=address)
        except ClientError:
            table.update_item(
                Key={"owner": owner, "kind": "profile"},
                UpdateExpression="REMOVE #t",
                ExpressionAttributeNames={"#t": "topic", "#r": "revision"},
                ConditionExpression="#r=:r",
                ExpressionAttributeValues={":r": revision},
            )
            sns.delete_topic(TopicArn=topic)
            raise
    return item


def run(event, table, lookup, forecast):
    if not enabled():
        return
    if event.get("schedule"):
        sqs = boto3.client("sqs")
        options = {}
        while True:
            page = table.scan(
                ProjectionExpression="#o",
                ExpressionAttributeNames={"#o": "owner", "#t": "topic"},
                FilterExpression="attribute_exists(#t)",
                **options,
            )
            for row in page["Items"]:
                sqs.send_message(QueueUrl=os.environ["QUEUE"], MessageBody=row["owner"])
            if "LastEvaluatedKey" not in page:
                return
            options["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    for record in event["Records"]:
        check(record["body"], table, lookup, forecast)


def check(owner, table, lookup, forecast):
    item = lookup(table, owner)
    topic = item.get("topic")
    if not topic:
        return
    profile = json.loads(item["profile"])
    prefs = profile["notifications"]
    if not all(prefs.get(k) for k in ("enabled", "consent", "automatic", "email")):
        return
    sns = boto3.client("sns")
    subs = sns.list_subscriptions_by_topic(TopicArn=topic)["Subscriptions"]
    if (
        len(subs) != 1
        or subs[0]["Endpoint"] != prefs["email"]
        or not subs[0]["SubscriptionArn"].startswith("arn:")
    ):
        return
    data = forecast(table, owner, profile)
    a = data.get("advisory")
    if (
        not a
        or a["level"] == "Routine awareness"
        or not a.get("coverageComplete")
        or data["meta"]["freshness"] != "recent"
        or data["meta"]["simulated"] is not False
        or datetime.fromisoformat(a["end"]).timestamp() <= time.time()
    ):
        return
    if lookup(table, owner).get("revision") != item["revision"]:
        return
    key = {"owner": owner, "kind": f"send#{topic}#{a['id']}"}
    try:
        table.put_item(
            Item={
                **key,
                "expires": int(time.time()) + 30 * 86400,
                "delivery": "pending",
            },
            ExpressionAttributeNames={"#pk": "owner"},
            ConditionExpression="attribute_not_exists(#pk)",
        )
    except ClientError as exc:
        if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return
        raise
    try:
        receipt = sns.publish(
            TopicArn=topic,
            Subject="Winter Heart Shield advisory",
            Message=f"{a['title']}\n{a['start']} to {a['end']}\nPlease check local conditions.",
        )
    except ClientError:
        table.delete_item(Key=key)
        raise
    table.update_item(
        Key=key,
        ExpressionAttributeNames={"#d": "delivery"},
        UpdateExpression="SET #d=:id",
        ExpressionAttributeValues={":id": receipt["MessageId"]},
    )
