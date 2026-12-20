"""Open-Meteo Geocoding API adapter with strict country and ambiguity validation."""

from __future__ import annotations

import unicodedata
from typing import Any

from winter_heart_shield.cache import BoundedTTLCache
from winter_heart_shield.config import Settings
from winter_heart_shield.exceptions import InvalidProviderResponseError, LocationResolutionError
from winter_heart_shield.logging_config import get_logger
from winter_heart_shield.models.location import LocationQuery, ResolvedLocation
from winter_heart_shield.providers.http_client import BoundedHttpClient


def _normalize_text(value: str) -> str:
    decomposed = unicodedata.normalize("NFKC", value).strip().lower()
    return " ".join(decomposed.split())


class OpenMeteoGeocodingProvider:
    """Resolves Indian and global cities via Open-Meteo Geocoding API."""

    provider_id = "open_meteo_geocoding"

    def __init__(
        self,
        http_client: BoundedHttpClient,
        settings: Settings | None = None,
        *,
        cache: BoundedTTLCache | None = None,
    ) -> None:
        self._http = http_client
        self._settings = settings or Settings()
        self._cache = cache
        self._logger = get_logger("winter_heart_shield.geocoding")

    def resolve(
        self,
        query: LocationQuery,
        *,
        correlation_id: str | None = None,
    ) -> ResolvedLocation:
        """Resolve a location query using direct coordinates or Open-Meteo geocoding."""
        # Direct coordinate bypass avoids unnecessary geocoding calls
        if query.latitude is not None and query.longitude is not None:
            tz = query.timezone or ("Asia/Kolkata" if query.country_code == "IN" else "UTC")
            city_label = query.city or f"Coordinates ({query.latitude:.3f}, {query.longitude:.3f})"
            country_code = query.country_code or "IN"
            parts = [city_label]
            if query.state:
                parts.append(query.state)
            parts.append(country_code)
            return ResolvedLocation(
                city=city_label,
                state=query.state,
                country_code=country_code,
                country_name="India" if country_code == "IN" else None,
                latitude=query.latitude,
                longitude=query.longitude,
                timezone=tz,
                canonical_name=", ".join(parts),
                provider_location_id=None,
                resolution_source="direct_coordinates",
            )

        assert query.city is not None
        cleaned_city = " ".join(unicodedata.normalize("NFKC", query.city).strip().split())
        if not any(ch.isalpha() for ch in cleaned_city):
            raise LocationResolutionError(
                "City name must contain alphabetic characters.",
                details={"city": query.city},
            )

        cache_key = (
            f"geo|{cleaned_city.lower()}|{(query.state or '').lower()}|"
            f"{(query.country_code or '').upper()}"
        )
        if self._cache is not None:
            cached = self._cache.get(cache_key)
            if isinstance(cached, ResolvedLocation):
                self._logger.info(
                    "geocoding.cache_hit",
                    extra={
                        "event": "geocoding_cache_hit",
                        "provider": self.provider_id,
                        "cacheStatus": "hit",
                        "city": cached.city,
                        "countryCode": cached.country_code,
                        "correlationId": correlation_id,
                    },
                )
                return cached

        params: dict[str, Any] = {
            "name": cleaned_city,
            "count": 10,
            "language": "en",
            "format": "json",
        }
        if query.country_code:
            params["countryCode"] = query.country_code

        url = f"{self._settings.geocoding_base_url}/search"
        payload = self._http.get_json(
            provider=self.provider_id,
            operation="geocode",
            url=url,
            params=params,
            correlation_id=correlation_id,
        )

        results = payload.get("results")
        if results is None:
            raise LocationResolutionError(
                f"No location match found for '{cleaned_city}'.",
                http_status_hint=404,
                details={"city": cleaned_city, "countryCode": query.country_code},
            )
        if not isinstance(results, list) or not results:
            raise LocationResolutionError(
                f"No location match found for '{cleaned_city}'.",
                http_status_hint=404,
                details={"city": cleaned_city, "countryCode": query.country_code},
            )

        selected = self._select_candidate(results, query=query, cleaned_city=cleaned_city)
        resolved = self._to_resolved_location(selected, fallback_tz=query.timezone)
        if self._cache is not None:
            self._cache.set(cache_key, resolved)
        return resolved

    def _select_candidate(
        self,
        results: list[Any],
        *,
        query: LocationQuery,
        cleaned_city: str,
    ) -> dict[str, Any]:
        valid_candidates = [item for item in results if isinstance(item, dict)]
        if not valid_candidates:
            raise InvalidProviderResponseError(
                "Geocoding response contained malformed candidate entries.",
                provider=self.provider_id,
            )

        # Enforce strict country code filtering so we never silently pick the wrong country
        if query.country_code:
            target_cc = query.country_code.upper()
            valid_candidates = [
                item
                for item in valid_candidates
                if str(item.get("country_code", "")).upper() == target_cc
            ]
            if not valid_candidates:
                raise LocationResolutionError(
                    f"City '{cleaned_city}' was not found in country '{target_cc}'.",
                    http_status_hint=404,
                    details={"city": cleaned_city, "countryCode": target_cc},
                )

        if query.state:
            target_state = _normalize_text(query.state)
            state_matches = [
                item
                for item in valid_candidates
                if target_state in _normalize_text(str(item.get("admin1", "")))
            ]
            if not state_matches:
                raise LocationResolutionError(
                    f"City '{cleaned_city}' was not found in state '{query.state}'.",
                    http_status_hint=404,
                    details={
                        "city": cleaned_city,
                        "state": query.state,
                        "countryCode": query.country_code,
                    },
                )
            valid_candidates = state_matches

        target_name = _normalize_text(cleaned_city)
        exact_name_matches = [
            item
            for item in valid_candidates
            if _normalize_text(str(item.get("name", ""))) == target_name
        ]
        pool = exact_name_matches or valid_candidates

        # Sort by population descending (missing population treated as 0)
        pool.sort(key=lambda item: float(item.get("population") or 0), reverse=True)

        if len(pool) >= 2 and not query.state:
            first, second = pool[0], pool[1]
            first_state = _normalize_text(str(first.get("admin1", "")))
            second_state = _normalize_text(str(second.get("admin1", "")))
            first_pop = float(first.get("population") or 0)
            second_pop = float(second.get("population") or 0)
            # Flag ambiguity when two distinct states share the exact city name with similar scale
            if (
                first_state
                and second_state
                and first_state != second_state
                and second_pop > 0
                and first_pop < second_pop * 1.5
            ):
                raise LocationResolutionError(
                    f"Ambiguous city '{cleaned_city}': multiple states match. Specify state.",
                    http_status_hint=400,
                    details={
                        "city": cleaned_city,
                        "candidates": [
                            {
                                "name": c.get("name"),
                                "state": c.get("admin1"),
                                "countryCode": c.get("country_code"),
                            }
                            for c in pool[:4]
                        ],
                    },
                )

        return pool[0]

    def _to_resolved_location(
        self,
        item: dict[str, Any],
        *,
        fallback_tz: str | None,
    ) -> ResolvedLocation:
        try:
            name = str(item["name"]).strip()
            lat = float(item["latitude"])
            lon = float(item["longitude"])
            country_code = str(item["country_code"]).strip().upper()
            tz = str(item.get("timezone") or fallback_tz or "").strip()
            if not tz:
                raise KeyError("timezone")
        except (KeyError, TypeError, ValueError) as exc:
            raise InvalidProviderResponseError(
                f"Geocoding candidate missing required geographical field: {exc}",
                provider=self.provider_id,
            ) from exc

        state = str(item["admin1"]).strip() if item.get("admin1") else None
        country_name = str(item["country"]).strip() if item.get("country") else None
        loc_id = str(item["id"]) if item.get("id") is not None else None
        parts = [p for p in (name, state, country_name or country_code) if p]

        return ResolvedLocation(
            city=name,
            state=state,
            country_code=country_code,
            country_name=country_name,
            latitude=lat,
            longitude=lon,
            timezone=tz,
            canonical_name=", ".join(parts),
            provider_location_id=loc_id,
            resolution_source="geocoding_api",
        )
