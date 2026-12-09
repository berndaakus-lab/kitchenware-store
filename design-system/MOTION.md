# Motion system: Efuabless Pot & Pan

Extends `MASTER.md`. Built with the `motion-design` skill (Premium archetype) alongside `frontend-design` and `ui-ux-pro-max`. Tokens live in `src/app/globals.css`; this file explains them and says which phase builds what.

## Decision record

`MASTER.md` originally allowed motion only in response to a person's action. The brief now asks for scroll reveals, staggered entrances and page transitions. That is the owner's call and is adopted, with these limits so it stays premium and never costs a sale:

1. **Products and checkout are never held back.** Nothing above the fold waits on JavaScript or an observer. The first row of any product grid, the hero photograph and everything on the checkout path are not revealed on scroll.
2. **Content is visible without JavaScript.** Scroll reveals hide content only inside `@media (scripting: enabled)`, and only below the fold.
3. **Each element moves once.** No looping animation except the loading shimmer, which exists only while content is loading.
4. **Only `transform` and `opacity` animate**, so nothing triggers layout or paint on a phone. Distances are fixed in CSS and reserve no space, so animation never shifts layout.

## Personality

**Premium**: elegant, controlled, no overshoot, no bounce. Calm rather than playful. One signature curve does about 80% of the work.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--dur-quick` | 150ms | Hover, press, colour change, small feedback |
| `--dur-base` | 300ms | Cart count, messages, dropdowns, page enter |
| `--dur-slow` | 500ms | Scroll reveals, hero, drawers, image zoom |
| `--ease-out` | `cubic-bezier(0.2, 0, 0, 1)` | Signature curve. Entrances and most state changes |
| `--ease-in` | `cubic-bezier(0.3, 0, 1, 1)` | Exits and dismissals (shorter than entrances) |
| `--reveal-distance` | 16px | Rise on scroll reveals (well under a third of the screen) |
| `--stagger` | 60ms | Step between siblings. Capped at 3 steps (180ms) so a whole group lands in under 500ms |

Rules of thumb: entrances run longer than exits; hover feedback is under 100ms to start; press is `scale(0.98)`; nothing is linear except the shimmer.

## What is built where

| # | Requirement | Approach | Phase |
|---|---|---|---|
| 1 | Scroll-triggered section reveals | `Reveal` (one shared IntersectionObserver, unobserves after use) | 3 |
| 2 | Staggered product entrances | `Reveal` with an index; delay is `(index mod 4) x 60ms`; the first row is excluded | 3 |
| 3 | Image hover and zoom | CSS scale 1.04 over 500ms, only on devices that can hover | 3 |
| 4 | Navigation and page transitions | React `ViewTransition` (built into Next.js 16): short fade and 8px rise between pages, header held still, no horizontal slides | 3 |
| 5 | Animated cart interactions | Header count pulses on add; button confirms with "Added"; message fades in | 3 (cart count), 4 (drawer, line changes, totals) |
| 6 | Button hover and press | One shared transition: colour 150ms, press `scale(0.98)` | 3 |
| 7 | Skeleton loading with shimmer | Same dimensions as real content, so no layout shift; shimmer is a transformed overlay, not a repainted gradient | 3 |
| 8 | Modal, drawer, dropdown transitions | Native `<dialog>` with `@starting-style`: drawer slides 100% to 0 in 500ms, backdrop fades; exit 300ms with `--ease-in` | 4 (cart drawer), 6 (admin dialogs) |
| 9 | Success and order confirmation | `SuccessMark`: a checkmark that draws itself (stroke offset) with the message rising in behind it. Used for newsletter now | 3 (newsletter), 4 and 5 (order confirmation) |
| 10 | Hero entrance | CSS only, no JavaScript: heading, text and buttons rise in on a 60ms stagger (about 350ms total). The photograph itself never fades, so it can't delay the largest paint | 3 |

## Guardrails

- **Reduced motion:** with `prefers-reduced-motion: reduce`, reveals show instantly, view transitions and animations are cut to nothing, the shimmer stops, and hover zoom is disabled. Information is identical.
- **Performance:** no scroll listeners, no parallax, no animation library, no `will-change` left on. The animation code adds under 1 KB of client JavaScript.
- **Resilience:** if JavaScript fails, everything is visible. If View Transitions are unsupported, navigation simply swaps pages.
- **Interactivity:** the view-transition overlay ignores pointer events, so a click during a transition still lands.
- **Checkout path (Phase 4):** no page transition delay on the cart or checkout steps; confirmation is the only celebratory moment, and it is a draw-in, not confetti.

## Testing

- Phase 3: reveals do not hide content before hydration for anything in the first viewport; reduced motion respected; 375px check; Lighthouse/Web Vitals on a deployed preview (not measurable locally).
- Phase 4: drawer open/close keyboard and focus order with motion on and off.

## Deliberately not done

Parallax, cursor effects, animated gradients, hero video, Lottie, number count-ups, confetti, horizontal page slides, and per-letter text animation. They fail the brief's own tests (distracting, heavy on phones) and do not help anyone buy kitchenware.

## Added later: buttons, loading mark and scroll effects

Adopted at the owner's request, with the same guardrails (transform and opacity only, reduced motion respected, nothing hidden when unsupported).

- **Buttons** are softly rounded (`--radius-button`, 0.625rem, also used by inputs) with a gentle gradient and shadow. Hover lifts 1px; press still scales to 0.98.
- **Loading mark** (`Spinner`, `Busy`, `LoadingMark` in `src/components/ui.tsx`): the logo's gold swoosh and leaf orbit a tiny pot. It loops while something is loading, so it is the second exception to "no looping animation" after the shimmer. Under reduced motion it holds still.
- **Scroll effects**, all CSS (scroll and view timelines), no JavaScript: a leaf-to-gold progress bar along the top, a shadow under the fixed header, and sections, headings, forms and panels that rise into place as they enter. Table rows settle in one after another. The cart and checkout (`data-no-fx`) and anything already using `Reveal` are left out. Browsers without scroll timelines show everything as before.

## Added later: admin shell

- **Phone menu** (`.drawer-left`, a native `<dialog>`): slides in from the left, 500ms ease-out in and 300ms ease-in out, with the backdrop fading, the same pattern as the cart drawer. Transform and opacity only. Reduced motion: effectively instant.
- Nothing else in the shell moves. Links change colour in 150ms.
