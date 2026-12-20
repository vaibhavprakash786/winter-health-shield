import json
from unittest.mock import Mock

import boto3
import pytest
from moto import mock_aws

from backend import alerts, cloud


@pytest.fixture
def table(monkeypatch):
    monkeypatch.setenv("AWS_DEFAULT_REGION", "ap-south-1")
    monkeypatch.setenv("PREFIX", "whs-test-")
    monkeypatch.setenv("ALERTS", "true")
    with mock_aws():
        yield boto3.resource("dynamodb").create_table(
            TableName="test",
            BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=[
                {"AttributeName": n, "AttributeType": "S"}
                for n in ("owner", "kind", "sort")
            ],
            KeySchema=[
                {"AttributeName": "owner", "KeyType": "HASH"},
                {"AttributeName": "kind", "KeyType": "RANGE"},
            ],
            GlobalSecondaryIndexes=[
                {
                    "IndexName": "Recent",
                    "Projection": {"ProjectionType": "ALL"},
                    "KeySchema": [
                        {"AttributeName": "owner", "KeyType": "HASH"},
                        {"AttributeName": "sort", "KeyType": "RANGE"},
                    ],
                }
            ],
        )


def call(table, path, user, body=None):
    claims = {
        "sub": user,
        "email": f"{user}@example.com",
        "email_verified": True,
        "token_use": "id",
    }
    return cloud.http(
        {
            "rawPath": "/api/" + path,
            "body": json.dumps(body or {}),
            "requestContext": {"authorizer": {"jwt": {"claims": claims}}},
        },
        table,
    )


def sample():
    return {
        "meta": {
            "city": "Patna",
            "clock": "2026-12-20T07:00:00Z",
            "simulated": False,
            "freshness": "recent",
        },
        "advisory": {
            "id": "a1",
            "title": "Cold",
            "level": "Caution",
            "coverageComplete": True,
            "start": "2099-01-01T00:00:00Z",
            "end": "2099-01-01T01:00:00Z",
        },
    }


def test_owner_and_history(table, monkeypatch):
    assert call(table, "history", None)["statusCode"] == 401
    profile = {
        "name": "Example",
        "age": 70,
        "city": "Patna",
        "conditions": [],
        "activity": "Morning",
        "accountEmail": "a@example.com",
        "notifications": {"enabled": False},
    }
    assert call(table, "profile", "a", profile)["statusCode"] == 200
    assert call(table, "profile", "b", profile)["statusCode"] == 409
    assert json.loads(call(table, "session", "b")["body"])["profile"] is None
    analyze = Mock(return_value={"statusCode": 200, "body": json.dumps(sample())})
    monkeypatch.setattr(cloud, "dashboard", analyze)
    for _ in range(2):
        assert call(table, "advisories", "a", {"city": "Mumbai"})["statusCode"] == 200
    assert analyze.call_args.args[0]["city"] == "Patna"
    assert len(json.loads(call(table, "history", "a")["body"])["history"]) == 1
    assert json.loads(call(table, "history", "b")["body"])["history"] == []


def test_confirmed_recipient_and_deduplication(table, monkeypatch):
    prefs = {
        "enabled": True,
        "consent": True,
        "email": "test@example.com",
        "automatic": True,
    }
    sns = Mock()
    sns.create_topic.return_value = {"TopicArn": "arn:test"}
    sns.publish.return_value = {"MessageId": "message"}
    monkeypatch.setattr(alerts.boto3, "client", lambda _: sns)
    item = alerts.save(table, "a", {}, {"notifications": prefs})
    sub = {"Endpoint": prefs["email"], "SubscriptionArn": "PendingConfirmation"}
    sns.list_subscriptions_by_topic.return_value = {"Subscriptions": [sub]}
    forecast = Mock(return_value=sample())
    alerts.check("a", table, cloud.lookup, forecast)
    forecast.assert_not_called()
    sub["SubscriptionArn"] = "arn:confirmed"
    for _ in range(2):
        alerts.check("a", table, cloud.lookup, forecast)
    sns.publish.assert_called_once()
    alerts.save(table, "a", item, {"notifications": {"enabled": False}})
    sns.delete_topic.assert_called_once()
    alerts.check("a", table, cloud.lookup, forecast)
    assert forecast.call_count == 2


def test_highlight_is_limited_to_supplied_facts(monkeypatch):
    from backend import brief

    client = Mock()
    monkeypatch.setenv("BEDROCK_MODEL", "test")
    monkeypatch.setattr(brief.boto3, "client", lambda *args, **kwargs: client)
    for answer in ("invented warning", "1"):
        client.converse.return_value = {
            "output": {"message": {"content": [{"text": answer}]}}
        }
        data = sample()
        data["advisory"].update(ruleId="cold", factors=["cold", "wind"])
        brief.highlight(data)
        assert data["advisory"].get("highlight") == ("wind" if answer == "1" else None)
        assert "Patna" not in str(client.converse.call_args)


def test_schedule_only_enqueues_opted_in_profiles(table, monkeypatch):
    queue = Mock()
    monkeypatch.setenv("QUEUE", "test")
    monkeypatch.setattr(alerts.boto3, "client", lambda _: queue)
    table.put_item(Item={"owner": "a", "kind": "profile", "topic": "topic"})
    table.put_item(Item={"owner": "b", "kind": "profile"})
    alerts.run({"schedule": True}, table, None, None)
    queue.send_message.assert_called_once_with(QueueUrl="test", MessageBody="a")


def test_private_planner_backup(table):
    snapshot = {
        "day": "2026-12-17",
        "readings": [
            {
                "id": "bp-1",
                "systolic": 123,
                "diastolic": 76,
                "date": "2026-12-17",
                "time": "09:30",
            }
        ],
        "medications": [
            {
                "id": "med-1",
                "name": "Example",
                "schedule": "Daily",
                "reminderTime": "10:00",
                "takenToday": True,
            }
        ],
        "prefs": {"disabledIds": [], "timeOverrides": {}, "customActivities": []},
        "done": {},
    }
    identity = {"accountEmail": "one@example.com"}
    request = dict(**identity, snapshot=snapshot)
    revision = json.loads(call(table, "planner", "one", request)["body"])["revision"]
    assert (
        json.loads(call(table, "planner", "one", identity)["body"])["snapshot"]
        == snapshot
    )
    assert call(table, "planner", "two", request)["statusCode"] == 409
    other = call(table, "planner", "two", {"accountEmail": "two@example.com"})
    assert json.loads(other["body"])["snapshot"] is None
    with pytest.raises(cloud.AccountError) as conflict:
        call(table, "planner", "one", request)
    assert conflict.value.code == 409
    snapshot["readings"][0]["systolic"] = -1
    with pytest.raises(cloud.AccountError) as bad:
        call(table, "planner", "one", dict(**request, revision=revision))
    assert bad.value.code == 400
    call(table, "planner", "one", dict(**identity, revision=revision, snapshot=None))
    assert (
        json.loads(call(table, "planner", "one", identity)["body"])["snapshot"] is None
    )


def test_outfit_requires_consent_and_only_returns_clothing(table, monkeypatch):
    client = Mock()
    client.detect_labels.return_value = {
        "Labels": [
            {"Name": "Person", "Confidence": 99},
            {"Name": "Jacket", "Confidence": 96},
        ]
    }
    monkeypatch.setattr(boto3, "client", lambda service: client)
    body = {"accountEmail": "one@example.com", "jpeg": "/9j/", "consent": False}
    monkeypatch.setenv("SCANS", "true")
    with pytest.raises(cloud.AccountError):
        call(table, "outfit", "one", body)
    client.detect_labels.assert_not_called()
    body["consent"] = True
    response = call(table, "outfit", "one", body)
    assert json.loads(response["body"])["detections"] == [
        {"garment": "Jacket", "confidence": 0.96}
    ]


def test_export_and_delete_only_current_user(table, monkeypatch):
    import time

    from backend import personal

    for user in ["one", "two"]:
        table.put_item(
            Item={
                "owner": user,
                "kind": "profile",
                "profile": json.dumps({"name": user}),
            }
        )
    assert json.loads(
        call(table, "export", "one", {"accountEmail": "one@example.com"})["body"]
    )["profile"] == {"name": "one"}
    assert (
        json.loads(
            call(table, "deliveries", "one", {"accountEmail": "one@example.com"})[
                "body"
            ]
        )["state"]
        == "Off"
    )
    assert (
        call(table, "delete", "one", {"confirm": "two@example.com"})["statusCode"]
        == 400
    )
    with pytest.raises(cloud.AccountError):
        call(table, "delete", "one", {"confirm": "one@example.com"})
    client = Mock()
    monkeypatch.setenv("POOL", "test")
    monkeypatch.setattr(boto3, "client", lambda service: client)
    personal.erase(
        table,
        "one",
        {"auth_time": time.time(), "cognito:username": "username"},
        cloud.lookup(table, "one"),
    )
    client.admin_delete_user.assert_called_once_with(
        UserPoolId="test", Username="username"
    )
    assert not cloud.lookup(table, "one")
    assert cloud.lookup(table, "two")
    assert call(table, "session", "one")["statusCode"] == 401

@pytest.mark.parametrize("action", [
    "session", "profile", "history", "planner", "outfit", "deliveries",
    "export", "delete", "advisories",
])
def test_no_identity_from_request_body(action):
    event = {
        "rawPath": "/api/" + action,
        "requestContext": {},
        "body": json.dumps({"owner": "other", "accountEmail": "other@example.com"}),
    }
    table = Mock()
    assert cloud.http(event, table)["statusCode"] == 401
    assert not table.mock_calls
