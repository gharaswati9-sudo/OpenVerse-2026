# Security and privacy (SRS §12)

- Server-side authorization everywhere; parameterized SQL; Zod on every input.
- HttpOnly, Secure, SameSite cookies; Origin/CSRF checks on writes.
- Headers: CSP, HSTS, frame protection, nosniff, Referrer-Policy, Permissions-Policy.
- Rate limit: login, username, Zone creation, invites, comments, reports, votes, uploads, geocoding.
- No arbitrary HTML or embeds. Images/video only, signed uploads, EXIF/GPS stripped.
- Location: ask after explaining; one-shot; store coarse; return distance bands; people radar off by default.
- Never log tokens, message bodies, exact location; scrub PII before error tracking. Server logs use structured JSON (`src/lib/observability/`) with redaction; Sentry disables PII/data collection and scrubs events before send.
- 18+ pilot. Allowing minors needs a redesign, not a checkbox change.
- India DPDP Act 2023 and Rules 2025: check what is in force at launch and get legal advice.
- Incident: detect → contain (flag off, rotate keys) → preserve → resolve → notify → review.
