import re

from winter_heart_shield.models.profile import ProfileContext


class AccountError(Exception):
    def __init__(self, code, message):
        self.code = code
        super().__init__(message)


def email_address(value):
    if (
        not isinstance(value, str)
        or len(value) > 254
        or not re.fullmatch(
            r"[a-zA-Z0-9_+.\-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+", value
        )
    ):
        raise AccountError(400, "Enter a valid email address.")
    return value.lower()


def label(s):
    if not isinstance(s, str) or len(s) > 100 or not any(c.isalpha() for c in s):
        raise AccountError(400, "Check your name and city.")
    return s.strip()


def validate_profile(data):
    context = ProfileContext.model_validate(data)
    if not context.age:
        raise AccountError(400, "Enter your age.")
    prefs = data.get("notifications")
    if not isinstance(prefs, dict) or type(prefs.get("enabled")) is not bool:
        raise AccountError(400, "Check your sharing preferences.")
    notifications = {"enabled": False}
    if prefs["enabled"]:
        if prefs.get("consent") is not True:
            raise AccountError(400, "Consent is required for family sharing.")
        notifications = {"enabled": True, "consent": True}
        if prefs.get("email"):
            notifications["email"] = email_address(prefs["email"])
            if prefs.get("automatic") is True:
                notifications["automatic"] = True
    return {
        "name": label(data.get("name")),
        "city": label(data.get("city")),
        "age": context.age,
        "conditions": context.conditions,
        "activity": context.activity_preference,
        "notifications": notifications,
    }
