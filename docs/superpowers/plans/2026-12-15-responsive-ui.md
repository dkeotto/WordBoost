# Responsive UI and Visual Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every WordBoost screen look correct and polished on 320px phones through 4K smart boards, starting with the practice screen and navbar.

**Architecture:** Add a token and base-component layer, `src/styles/theme.css`, imported after all existing CSS. Then restyle each page against those tokens and delete that page's old, conflicting rules from `App.css` and `Navbar.css` as we go. A browser audit script is the "test": it checks horizontal overflow, small tap targets and whether the practice screen fits the viewport, at six sizes.

**Tech Stack:** React 19 + Vite, plain CSS. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-15-responsive-ui-design.md`

## Global Constraints

- Keep the brand colors: primary `#FF9F1C`, secondary `#FFB300`, near-black background `#121212`.
- `color-scheme: dark` everywhere. Nothing may change with the OS light or dark setting.
- Standard breakpoints only: phone `< 640px`, tablet `640–1023px`, desktop `1024–1599px`, big screen `≥ 1600px`. The navbar collapses into the drawer below `1100px`, its existing behavior.
- Tap targets must be at least 44×44px on touch widths.
- No horizontal scroll at any of the six audit sizes: 360×740, 390×844, 768×1024, 1024×768, 1440×900, 1920×1080.
- CRLF line endings in every touched file.
- No change to the behavior or flow of any view.

## Review Focus

- **Phones with the light system theme:** pages must render dark and identical to dark mode. Task 1 removes the starter light block, and the audit checks `getComputedStyle(button).backgroundColor` stays dark when light mode is emulated.
- **Long words and meanings** (for example "acknowledgement", or a meaning of 60 or more characters): text must wrap inside the card with no overflow. Task 3's audit injects a long term.
- **Short landscape phones (844×390):** the practice screen may scroll, but no controls may overlap. Task 3 adds that size to its audit.
- **Notch and home-bar phones:** the navbar and drawer must respect `env(safe-area-inset-*)`. Task 2.
- **Large-screen classrooms at 1920 and above:** text must stay readable from a distance. The root font scales to 22px, and the audit checks the card term is at least 64px at 1920.

---

### Task 1: Theme layer and base reset

**Files:**
- Create: `ydt-kelime-pratigi/src/styles/theme.css`
- Create: `ydt-kelime-pratigi/scripts/ui-audit.js` (run in the browser pane, not in Node)
- Modify: `ydt-kelime-pratigi/src/index.css`: replace the Vite starter styles with a minimal dark reset (`color-scheme: dark`, no `prefers-color-scheme: light` block, no purple link and button colors). Keep the trailing component rules that live there.
- Modify: `ydt-kelime-pratigi/src/App.jsx`: add `import "./styles/theme.css";` directly after `import "./App.css";`.

**Interfaces:**
- **Produces CSS custom properties on `:root`:**
  - Colors: `--wb-bg`, `--wb-surface`, `--wb-surface-2`, `--wb-border`, `--wb-text`, `--wb-muted`, `--wb-primary`, `--wb-secondary`, `--wb-success`, `--wb-danger`.
  - Radii: `--wb-radius-sm`, `--wb-radius-md`, `--wb-radius-lg` (12, 16 and 24px), `--wb-radius-pill`.
  - Spacing: `--wb-space-1` through `--wb-space-6`.
  - Shadows: `--wb-shadow-1`, `--wb-shadow-2`.
  - Layout: `--wb-content-max` (720px by default, 960px at 1600px and wider).
- **Root font size:** `html { font-size: clamp(16px, 0.55vw + 13.5px, 18px) }`, then `22px` from `min-width: 1600px`.
- **`window.wbAudit(opts?)`:**
  - Returns `{ width, height, overflowX: string[], smallTargets: string[], practiceFits: boolean|null, termPx: number|null }`.
  - `overflowX` lists non-fixed elements whose right edge exceeds `clientWidth`, ignoring elements inside closed drawers.
  - `smallTargets` lists visible buttons, links and selects smaller than 44px on either side, but only when the width is below 1024.
  - `practiceFits` is true when the bottom of `.answer-buttons` is at most `innerHeight` on the practice view, and null on any other view.

- [ ] **Step 1:** Write `scripts/ui-audit.js`. Run it on the live site at 375×812. Expected: `practiceFits: false`. This confirms the failing baseline.
- [ ] **Step 2:** Write `theme.css` with the tokens and the root font scaling. Rewrite `index.css` as described above. Add the import.
- [ ] **Step 3:** Run `npm --prefix ydt-kelime-pratigi run build`. Expected: build succeeds. Emulate the light color scheme and run the audit. Expected: the button background is still a dark color.
- [ ] **Step 4:** Commit with the message "Add theme tokens and dark-only base reset".

### Task 2: Navbar and drawer

**Files:**
- Modify: `ydt-kelime-pratigi/src/styles/theme.css` (navbar section)
- Modify: `ydt-kelime-pratigi/src/components/Navbar.css`: delete the rules the new section replaces, so that no two rules set the same property on the same selector.

**Interfaces:**
- Consumes the Task 1 tokens. Class names stay unchanged: `.navbar`, `.navbar-container`, `.nav-link`, `.dropdown-title`, `.dropdown-content`, `.nav-menu-drawer*`.

- [ ] **Step 1:** Audit at all six sizes, with the drawer open at 390 and at 768. Record the current problems: uneven item widths, and the dropdown arrow sitting below the label.
- [ ] **Step 2:** Restyle. At 1100px and wider: a single-row bar with pill links of equal height, and the active link filled with the primary color at low alpha. Below 1100px: a full-height drawer where every item is a 48px-tall row at 100% width. The dropdown arrow sits inline at the right end of the row, and the drawer gets safe-area padding.
- [ ] **Step 3:** Run the audit at the six sizes, with the drawer open at the touch sizes. Expected: `overflowX` is empty and `smallTargets` is empty. Screenshots must show aligned, equal-width items.
- [ ] **Step 4:** Commit with the message "Restyle navbar and mobile drawer".

### Task 3: Practice screen fits one viewport

**Files:**
- Modify: `ydt-kelime-pratigi/src/styles/theme.css` (practice section)
- Modify: `ydt-kelime-pratigi/src/App.css`: delete the duplicate `.flashcard-container`, `.flashcard`, `.card-front h2`, `.card-back h3`, `.stats*` and `.controls` rules, including those inside media queries. The new section becomes their single source.
- Modify: `ydt-kelime-pratigi/src/components/StatsPanel.jsx`: markup only. Add a `stats-chip` class to each `.stat` so it can be styled as a chip. Logic stays unchanged.

**Interfaces:**
- Consumes the Task 1 tokens and `wbAudit`.

- [ ] **Step 1:** Run the audit at the six sizes plus 844×390. Expected: `practiceFits` is false at 375, 768 and 1024×768. This is the failing baseline.
- [ ] **Step 2:** Restyle:
  - The page title is smaller on phones.
  - The stats become one row: three chips, the reset button as a small chip, and the level select on the same row from 640px up, or on its own row below that.
  - The card height is `clamp(220px, calc(100dvh - <header + stats + buttons>), 520px)`.
  - The answer buttons are 56px tall and at full width.
  - On big screens, the column uses `--wb-content-max` and the term is `clamp(2rem, 6vw, 4.5rem)`.
- [ ] **Step 3:** Run the audit with the long-term check: set the term to "acknowledgement" and the meaning to a 70-character string.
  - At 360, 390, 768, 1024×768, 1440 and 1920: `practiceFits` is true and `overflowX` is empty.
  - At 1920: `termPx` is at least 64.
  - At 844×390: `overflowX` is empty.
- [ ] **Step 4:** Run `npm test` from the repo root (46 pass) and the frontend build. Commit with the message "Fit practice screen on every viewport". Open the PR (stage 1), merge it after CI passes and the owner approves, then check the live site at 390 and at 1920.

### Task 4 (stage 2): Remaining app views

**Files:**
- Modify: `theme.css` (shared `.wb-page` section), plus the matching blocks in `App.css` for: word-list, test, matching-game, draw-reveal, favorites and wrong-words, phrasal and synonyms (both the practice and list views), dashboard (`DashboardView.jsx` inline styles moved to classes), profile, leaderboard, room-menu and room, speaking, ai-chat and ai-writing.

- [ ] **Step 1:** Audit each view at the six sizes and list the failures for each view.
- [ ] **Step 2:** Apply the shared page shell: a container using `--wb-content-max`, the heading scale and card surfaces. Fix each listed failure, deleting the old conflicting rules.
- [ ] **Step 3:** Re-audit. Expected: `overflowX` and `smallTargets` are empty for every view at every size. Take a screenshot of each view at 390 and at 1920.
- [ ] **Step 4:** Build, run the tests and commit with the message "Apply responsive page shell to app views". Open the PR (stage 2).

### Task 5 (stage 3): Pricing, info, legal, classroom, login modal, admin

**Files:**
- Modify: `LegalPages.css`, `SiteInfoPage.css`, `AdminPanel.css`, `theme.css`. Move the inline styles of `ClassroomView.jsx` and `LoginModal.jsx` into classes in `theme.css`.
- Modify: `PricingPage.jsx`: remove the visitor-facing developer note that mentions `PADDLE_PRICE_IDS` and `displayPrice`.

- [ ] **Steps 1–4:** Same audit, fix, re-audit and commit cycle as Task 4. Commit with the message "Responsive pricing, info, classroom, login and admin". Open the PR (stage 3).
