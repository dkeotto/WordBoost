# Responsive UI and visual refresh: design

Date: 2026-12-15. Status: approved by the owner in chat ("tamam evet optimize ve cok guzel bir dizayna ... sahip olsun").

## Intent

The owner sees WordBoost looking right on their own computer, but broken or different on phones, tablets and classroom smart boards. They want:

- every device to look and work as well as their desktop does;
- a general visual upgrade, so the site looks more attractive and polished.

## What we found (live site, 2026-12-15)

- **Phone (375×812):** the title and stats box fill half the screen and push the word card below the fold. You have to scroll for every answer.
- **Tablet (768×1024, 1024×768):** the stats wrap 2+1. The answer buttons sit below the fold. The menu drawer's items have uneven widths.
- **Smart board (1920×1080):** all content sits in a 600px column with small type. It is unreadable from the back of a classroom.
- **Root cause:**
  - `App.css` is about 8,100 lines, with 32 media queries at roughly 15 different breakpoints. Many rules are duplicated (for example, `.flashcard-container` is defined 3 times plus 6 media overrides), so which rule wins depends on the screen size.
  - `index.css` still holds the Vite starter styles, including a `prefers-color-scheme: light` block. That block turns buttons light and text dark on phones set to light mode, which is the main reason "my phone looks different".
  - About 160 inline `style={{}}` blocks, mostly in ClassroomView, LoginModal and App, bypass CSS entirely.
- **Pricing page:** shows the developer note "PADDLE_PRICE_IDS ... displayPrice" to visitors.

## Goals

1. The site looks and works correctly from 320px phones to 4K smart boards. That means no horizontal scrolling, no clipped text, and tap targets of at least 44px.
2. The practice screen fits in one viewport on every device: title, card and answer buttons, with no scrolling.
3. It renders identically regardless of the device's light or dark system setting.
4. One consistent visual language across all pages: buttons, cards, inputs, spacing, type scale and radii.
5. On large screens, the type and the card scale up so a class can read them.
6. The whole thing looks more modern and attractive, while keeping the orange-on-black identity.

## Non-goals

- No new features and no changes to page structure or flows.
- No new brand: the colors stay orange (#FF9F1C) and amber (#FFB300) on near-black.
- No CSS framework migration (no Tailwind or similar).

## Anti-goals (a failure even if it "works")

- Any page left half-styled, or looking worse than today on the owner's desktop.
- Shipping a stage without checking it at all six target sizes.

## Approaches considered

1. **Full rewrite of all CSS.** Cleanest result, but 19k lines across files make it a multi-day effort with high regression risk on pages that are rarely visited. Rejected.
2. **Patch individual breakpoints where they break.** Cheap, but it adds more rules to an already conflicting pile and does not produce a consistent look. Rejected.
3. **Chosen: a design-system layer plus a targeted cleanup.**
   - Add `src/styles/theme.css` with design tokens: colors, fluid type scale (`clamp`), spacing and radii.
   - Add base components on top of the tokens: buttons, cards, inputs, selects, badges.
   - Add a small set of standard breakpoints: phone < 640, tablet 640–1023, desktop 1024–1599, big screen ≥ 1600.
   - Import it after the existing CSS, so it wins.
   - Restyle each page with the tokens, deleting the old conflicting blocks for that page as we go, so the old and new rules do not fight.

## Design decisions

- **Theme:** `color-scheme: dark` everywhere. Remove the Vite boilerplate light-mode block.
- **Fluid scaling:** the root font size grows from 16px on phones to 18px on desktop, and up to 22px on screens ≥ 1600px wide, using `clamp`. Sizes are in rem, so everything scales together on smart boards.
- **Practice screen:**
  - A compact stats bar: one row of three chips, plus the level select and reset.
  - The card height uses the viewport (`dvh`), so title, card and answer buttons fit on one screen.
  - The answer buttons are large and thumb-friendly.
  - On big screens, the content column widens to about 960px.
- **Navbar:**
  - Desktop: one row with consistent pill links.
  - Below 1100px, a drawer with equal-width items and aligned dropdown arrows.
  - Safe-area padding for phones with a notch.
- **Visual polish:**
  - Subtle gradient surfaces and 1px hairline borders.
  - Soft shadows and a consistent 12/16/24px radius scale.
  - Clear hover, focus and pressed states.
  - Respect `prefers-reduced-motion`.
- **Smart board (owner's call deferred, my call):** no separate "class mode". The fluid scaling above makes the existing screens readable on big screens. A dedicated presenter mode can come later if wanted.

## Stages (each one is shipped and verified on its own)

1. Theme layer, base reset fix, navbar and practice screen.
2. Word list, test, matching and other games, favorites and wrong words, phrasal verbs and synonyms, dashboard, profile, leaderboard, rooms.
3. Pricing, info, legal, classroom, login modal and admin panel.

## Verification

For every stage, take screenshots at these sizes:

- 360×740 and 390×844 (phones)
- 768×1024 and 1024×768 (tablet portrait and landscape)
- 1440×900 (laptop)
- 1920×1080 (smart board)

Also run a script check for horizontal overflow, run a frontend build, and run the backend tests. This is browser emulation only: physical devices (iOS Safari in particular) need a quick check by the owner after release.

## Left to the builder

The exact token values, the shadow and gradient details, and which old rules can be deleted safely.
