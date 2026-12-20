"""Conservative winter comparison preferences, not medical exposure limits."""

from datetime import datetime, timedelta
from typing import Any


def nominate(day: dict[str, Any], now: datetime, sunrise: datetime, sunset: datetime) -> None:
    candidates = []
    required = {
        "feelsLike",
        "usAqi",
        "pm25",
        "windKmh",
        "cloudPercent",
        "sunshineMinutes",
        "uv",
        "precipitationPercent",
    }
    for hour in day.get("hourly", []):
        start = datetime.fromisoformat(hour["at"])
        end = start + timedelta(hours=1)
        if start < max(now, sunrise) or end > sunset or not required.issubset(hour):
            continue
        if any(
            start < datetime.fromisoformat(w["end"]) and end > datetime.fromisoformat(w["start"])
            for w in day["windows"]
        ):
            continue
        if (
            hour["usAqi"] > 100
            or hour["windKmh"] >= 20
            or hour["feelsLike"] <= 10
            or hour["uv"] >= 3
            or hour["precipitationPercent"] >= 30
            or hour["cloudPercent"] > 80
            or hour["sunshineMinutes"] < 15
        ):
            continue
        candidates.append(hour)
    if candidates:
        best = max(candidates, key=lambda h: (h["sunshineMinutes"], -h["pm25"]))
        day["suggestedAt"] = best["at"]
        day["reason"] = "Most predicted sunshine among eligible hours outside warning periods."
    else:
        day["reason"] = "No complete daylight hour met the winter weather and air filters."
