"""Optional extractive summary. Bedrock selects one existing environmental fact."""

import json
import os

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError


def highlight(payload):
    model = os.getenv("BEDROCK_MODEL")
    primary = payload.get("advisory")
    if not model or not primary or payload["meta"]["freshness"] != "recent":
        return
    facts = primary.get("factors", [])
    if len(facts) < 2:
        return
    try:
        client = boto3.client(
            "bedrock-runtime",
            config=Config(
                connect_timeout=1, read_timeout=2, retries={"total_max_attempts": 1}
            ),
        )
        # Only the engine's factor labels and rule ID are sent, never the profile or city.
        prompt = (
            "Pick the most relevant environmental factor for the rule. "
            "Return only its zero-based integer index. "
            + json.dumps({"rule": primary["ruleId"], "factors": facts})
        )
        response = client.converse(
            modelId=model,
            messages=[{"role": "user", "content": [{"text": prompt}]}],
            inferenceConfig={"maxTokens": 12, "temperature": 0},
        )
        answer = response["output"]["message"]["content"][0]["text"].strip()
        if answer in {str(i) for i in range(len(facts))}:
            primary["highlight"] = facts[int(answer)]
    except (
        ClientError,
        BotoCoreError,
        KeyError,
        TypeError,
        IndexError,
        AttributeError,
    ):
        return
