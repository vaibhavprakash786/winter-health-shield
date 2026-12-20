import json
from datetime import datetime

from examples.lambda_integration import lambda_handler
from winter_heart_shield import to_frontend_dashboard
from winter_heart_shield.engine.daylight import nominate
from winter_heart_shield.models.response import AnalysisResult


def dashboard(body):
    """Enrich only the local UI contract, using one analysis for both series."""
    response = lambda_handler({"body": body})
    if response["statusCode"] != 200:
        return response
    result = AnalysisResult.model_validate_json(response["body"])
    activity = (body.get("profile") or {}).get("activity", "No preference")
    payload = to_frontend_dashboard(result, activity=activity)
    payload["meta"]["simulated"] = result.mode.value == "demo"
    # Keep unknown measurements distinct from legitimate zero readings.
    weather = result.current.weather
    if weather and "weather" in payload:
        payload["weather"].update(
            wind=weather.wind_speed_kmh,
            humidity=weather.humidity_percent,
            feelsLike=weather.apparent_temperature_c,
        )
    primary = result.advisories.primary
    if primary and "advisory" in payload:
        payload["advisory"].update(
            ruleId=primary.rule_id,
            ruleVersion=primary.rule_version,
            coverageComplete=primary.coverage_complete,
            personalizationNote=primary.personalization_note,
            leadTimeMinutes=primary.lead_time_minutes,
        )
    readings = {h.valid_at: h for h in result.forecast.hourly_weather}
    dates = {d.date: d for d in result.forecast.daily_weather}
    particles = {p.valid_at: p for p in result.forecast.hourly_air_quality}
    windows = [
        {"start": w.window_start.isoformat(), "end": w.window_end.isoformat()}
        for w in result.advisories.active + result.advisories.upcoming
        if w.priority.value != "routine"
    ]
    payload["warnings"] = [
        {
            "id": w.id,
            "start": w.window_start.isoformat(),
            "end": w.window_end.isoformat(),
            "title": w.title,
            "explanation": w.reason,
        }
        for w in result.advisories.active + result.advisories.upcoming
        if w.priority.value != "routine" and w != result.advisories.primary
    ]
    for day in payload.get("forecast", []):
        day["windows"] = windows
        daily = dates.get(day["at"][:10])
        if daily and daily.sunrise and daily.sunset:
            day.update(
                sunrise=daily.sunrise.isoformat(), sunset=daily.sunset.isoformat()
            )
        for hour in day.get("hourly", []):
            at = datetime.fromisoformat(hour["at"])
            air = particles.get(at)
            if air and air.pollutants.pm25 is not None:
                hour["pm25"] = air.pollutants.pm25
            if air and air.scale.value == "US_AQI" and air.aqi is not None:
                hour["usAqi"] = air.aqi
            wx = readings[at]
            for k, v in {
                "windKmh": wx.wind_speed_kmh,
                "humidity": wx.humidity_percent,
                "uv": wx.uv,
                "sunshineMinutes": wx.sunshine_minutes,
                "directWm2": wx.direct_wm2,
                "precipitationPercent": wx.precipitation_percent,
                "cloudPercent": wx.cloud_percent,
            }.items():
                if v is not None:
                    hour[k] = v
        if (
            daily
            and daily.sunrise
            and daily.sunset
            and payload["meta"]["freshness"] == "recent"
        ):
            nominate(day, result.generated_at, daily.sunrise, daily.sunset)
    return {"statusCode": 200, "body": json.dumps(payload, ensure_ascii=False)}
