---
name: ui-component
description: Use when building or changing screens and components.
---

1. Follow `DESIGN.md` tokens; no raw hex values in components.
2. Server components by default; `"use client"` only for interaction.
3. Design mobile (360px) first.
4. Ship all states: loading, empty (with next action), error + retry, permission denied, offline, success.
5. Semantic HTML, labels, visible focus, 44px touch targets, reduced motion.
6. Never signal state by colour alone. Map content must also exist as a list.
