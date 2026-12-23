# Design system

**Feel:** playful, energetic, youth-club. Friendly zombie crew; loud in celebration, calm while working.
**Tagline:** Create Your Zone. Change Your World. (the logo art carries the short form "Create Your Zone.")

## Colour tokens (sampled from the logo, then tuned)

| Token                      | Hex               | Use                                        |
| -------------------------- | ----------------- | ------------------------------------------ |
| `ink`                      | #0B0225           | dark background; text on light             |
| `surface`                  | #170B38           | cards on dark                              |
| `purple`                   | #7B14D9           | primary buttons (white text), brand frames |
| `purple-bright`            | #B000F8           | decoration only, not small text            |
| `lime`                     | #B8F800           | highlight, CTA on dark (ink text), XP      |
| `lilac`                    | #F8E0F8           | soft fills, light-mode tint                |
| `paper`                    | #FCF8FF           | light background                           |
| `text-dark` / `text-light` | #F8F5FF / #0B0225 | body text                                  |

Semantic: success #1F9D55, warning #B7791F, danger #D92D4A, info #2563EB. Always pair with icon + text.
Never put lime text on light backgrounds. Check every new pair for 4.5:1.

## Type

Display: **Baloo 2** (headings, celebrations). Body: **Inter**. Load through `next/font`.
Scale: 12 / 14 / 16 / 20 / 24 / 32 / 40. Body minimum 16px on mobile.

## Shape and motion

4px spacing grid; radius 12 (controls), 20 (cards), full (chips). Thick 2px borders on feature cards.
Motion 150–250ms; small bounce only for rewards; respect `prefers-reduced-motion`. No autoplay.

## Layout

Mobile bottom nav: Home, Radar, Zones, Learn, Profile; Inbox as a top-bar icon. Desktop: left side nav. Content max 1200px. Dark is the default; light supported.

## Components

Zone card, quest card (status + deadline in user's timezone), activity card (approximate area), role chip, XP/badge chip, safety banner, report menu, empty state with mascot.

## Voice

Short, warm, plain. Use "Zone", "Quest", "Activity", "Quest Game", "Skill Path" consistently. No guilt or urgency tricks.

## Logo

Files: `public/brand/` (see its README). Full wordmark ≥ 240px wide; below that use the skull mark. Keep clear space equal to the skull's height. Do not recolour, stretch or add effects.
