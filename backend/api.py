
import json

from aws_lambda_powertools import Logger
from aws_lambda_powertools.event_handler import (
    APIGatewayHttpResolver,
    Response,
)

logger = Logger(service="winter-health-shield")


def create_app(analyze, verified_profile=None):
    app = APIGatewayHttpResolver()

    def analyze_city(profile=None):
        try:
            data = app.current_event.json_body
        except ValueError:
            data = None

        city = data.get("city") if isinstance(data, dict) else None

        if (
            not isinstance(city, str)
            or len(city) > 100
            or not any(c.isalpha() for c in city)
        ):
            return Response(
                status_code=400,
                content_type="application/json",
                body=json.dumps({"error": "Enter a valid city"}),
            )

        result = analyze({
            "city": city.strip(),
            "countryCode": "IN",
            "mode": "live",
            "profile": profile,
        })

        return Response(
            status_code=result["statusCode"],
            content_type="application/json",
            body=result["body"],
        )

    @app.post("/api/outlook")
    def outlook():
        logger.info("Public outlook API request received")
        return analyze_city()

    @app.post("/api/advisories")
    def advisories():
        if verified_profile is None:
            return Response(
                status_code=401,
                content_type="application/json",
                body=json.dumps({"error": "Authentication required"}),
            )

        logger.info("Personalized advisory API request received")
        return analyze_city(verified_profile)

    return app


def dispatch_request(path, city, analyze, profile=None):
    app = create_app(analyze, verified_profile=profile)

    event = {
        "version": "2.0",
        "routeKey": f"POST {path}",
        "rawPath": path,
        "rawQueryString": "",
        "headers": {
            "content-type": "application/json"
        },
        "requestContext": {
            "stage": "$default",
            "http": {
                "method": "POST",
                "path": path,
            },
        },
        "body": json.dumps({"city": city}),
        "isBase64Encoded": False,
    }

    return app.resolve(event, None)


def dispatch_outlook(city, analyze):
    return dispatch_request("/api/outlook", city, analyze)


def dispatch_advisories(city, profile, analyze):
    return dispatch_request(
        "/api/advisories", city, analyze, profile
    )


if __name__ == "__main__":

    def mock_analyze(data):
        return {
            "statusCode": 200,
            "body": json.dumps({
                "city": data["city"],
                "personalized": data["profile"] is not None,
            }),
        }

    assert dispatch_outlook("Patna", mock_analyze)["statusCode"] == 200
    assert dispatch_outlook("", mock_analyze)["statusCode"] == 400

    profile = {"age": 65, "activity": "Morning"}

    result = dispatch_advisories("Patna", profile, mock_analyze)

    assert result["statusCode"] == 200
    assert json.loads(result["body"])["personalized"] is True

    unauthorized = dispatch_advisories("Patna", None, mock_analyze)

    assert unauthorized["statusCode"] == 401

    print("All API routing tests passed")
