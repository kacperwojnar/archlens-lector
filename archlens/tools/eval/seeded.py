"""Seeded review cases in the demo-shop style. Each case mutates a clean change."""
from __future__ import annotations

CASES = [
    {"id": "unregistered-consumer", "bug": "consumer-not-registered",
     "summary": "A new consumer is added but AddConsumer is omitted."},
    {"id": "publish-before-save", "bug": "publish-before-save",
     "summary": "Publish runs before SaveChanges."},
    {"id": "missing-auth", "bug": "endpoint-missing-auth",
     "summary": "A new endpoint skips the admin check its siblings use."},
    {"id": "route-one-side", "bug": "frontend-unknown-route",
     "summary": "The frontend route is renamed and the backend is not."},
    {"id": "enum-unhandled", "bug": "enum-unhandled",
     "summary": "A new enum value is not handled in a switch."},
    {"id": "status-unguarded", "bug": "status-without-guard",
     "summary": "A status is set without checking the current status."},
]
