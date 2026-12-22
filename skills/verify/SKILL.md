---
name: verify
description: Use before calling any step or phase done.
---

1. `npm run lint && npm run typecheck && npm run test && npm run build`
2. `npm run test:e2e` for affected flows.
3. Open the screen at 360px and desktop; keyboard through it.
4. Re-read the step's FR IDs one by one against behaviour.
5. Run the `security-privacy` checks if relevant.
6. Report failures and anything not run. Never tick a box on an assumption.
