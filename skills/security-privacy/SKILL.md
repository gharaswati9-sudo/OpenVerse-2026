---
name: security-privacy
description: Use when touching auth, roles, private data, location, uploads or moderation.
---

Read `docs/SECURITY_PRIVACY.md`. Then check:
- Can changing an ID expose another user's or private Zone's data? Write that test.
- Does any response, log or error include exact coordinates, email, tokens or reporter identity?
- Is the endpoint rate-limited and CSRF/Origin safe?
- Uploads: signed, type and size verified server-side, EXIF removed.
- Private or invisible resources return 404, not 403.
- Privileged actions write an audit row.
