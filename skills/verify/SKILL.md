---
name: verify
description: Use before calling any step or phase done.
---

1. Run `node scripts/testlint.js` (lint → typecheck → unit → build) once; the script lives in `scripts/` and is manual-only, do not run checks in a loop while building.
2. For affected UI flows run `node scripts/testlint.js --only=e2e` (needs Playwright browsers).
3. Open the screen at 360px and desktop; keyboard through it.
4. Re-read the step's FR IDs one by one against behaviour.
5. Run the `security-privacy` checks if relevant.
6. Report failures and anything not run. Never tick a box on an assumption.
