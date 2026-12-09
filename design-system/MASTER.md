# Design system: Efuabless Pot & Pan

Source of truth for the visual identity. Tokens live in `src/app/globals.css`; this file explains the choices.
Page-specific overrides, if ever needed, go in `design-system/pages/<page>.md` and win over this file.

**How this was produced.** Built from the `frontend-design` skill's process (plan, review against the brief, then build) and cross-checked against the `ui-ux-pro-max` rules and data files. The `ui-ux-pro-max` search script needs Python, which is not installed on this machine, so its CSV data was read directly rather than queried. Its e-commerce luxury suggestion (liquid glass, black and gold) was not adopted: it conflicts with the brief's ban on generic, effect-heavy styling.

## Principle

Product-first and tactile, like a well-lit shop counter. The memorable element is the photography standard: every product sits on the same pale surface, so the catalogue reads as one collection. Everything else stays quiet.

## Colour

| Token | Hex | Role |
|---|---|---|
| `paper` (porcelain) | `#FFFFFF` | Page background |
| `surface` (stone) | `#F3F2EF` | Photo plates, quiet panels, cart, forms, filters |
| `ink` (cast iron) | `#16181D` | Text |
| `ink-muted` | `#55595F` | Secondary text |
| `line` | `#E6E3DD` | Decorative hairlines between content |
| `line-strong` | `#767A80` | Input and control borders |
| `enamel` (enamel blue) | `#1F3A68` | The single action colour (buttons, links, focus) and the brand signature |
| `enamel-strong` | `#162B4F` | Hover and pressed |
| `on-enamel` | `#FFFFFF` | Text on enamel |
| `brass` (brass gold, from the logo) | `#C8A24C` | Decoration only: badges and small ornaments |
| `pepper` | `#B3261E` | Sale, low stock, errors |

Direction "Enamel and iron", approved in Phase A of the redesign. Contrast on `paper` (computed): ink 17.8:1, ink-muted 7.1:1, enamel 11.3:1, pepper 6.5:1, line-strong 4.3:1. On `enamel`: on-enamel 11.3:1. `brass` is about 2.3:1 on white and `line` is 1.2:1, so neither is used for text or for control borders. Ink on brass is 7.6:1, so text on a brass badge is ink. Light theme only: product photography is shot for a light surface, and a dark mode would double the testing for no customer benefit. Revisit if the client asks.

Colour never carries meaning alone: sale and stock states always include text.

## Typography

- **Display: Gloock** (400). Headlines at 24px and above. High contrast and confident. Prices and totals are never set in it.
- **UI and body: Plus Jakarta Sans.** Everything else, including product names, prices and totals (tabular figures).
- Both faces include the cedi sign (₵). The previous pair did not, so it fell back to another face.
- Sentence case everywhere. No all-caps labels, no single-word emphasis in headlines.
- Scale: body 16px / 1.55; heading 24px; title fluid 28 to 40px; display fluid 40 to 72px. Line length under 70 characters for body copy.
- Prices use tabular numerals so columns align.

## Layout

- Left-aligned. Asymmetric hero built around one large product photograph.
- Max content width 72rem, side gutters 20px (mobile) and 32px (tablet and up).
- Product grids are borderless: image on the paper surface, name and price beneath. No card shells, no shadows.
- Square corners everywhere (`--radius-sm` and `--radius-md` are 0 in `globals.css`; raise them to soften every control at once). No pill shapes; the quantity stepper is square too.
- Spacing on a 4px grid; sections separated by whitespace, with hairlines only where they separate real content (cart lines, order summary).

## Components

- **Buttons:** primary is solid enamel with on-enamel text; secondary is an ink outline. Minimum 44px tall. Label says exactly what happens ("Add to cart", "Pay now"), never "Submit".
- **Forms:** visible labels above fields (never placeholder-only), borders in `line-strong`, errors below the field in pepper with text, helper text in ink-muted, correct `inputmode` and `autocomplete`.
- **Focus:** 2px enamel outline with 3px offset, always visible.
- **Stock:** "In stock", "Only 3 left" (pepper), "Out of stock" (ink-muted). Text, not colour alone.

## Motion

Superseded by `MOTION.md` (Premium archetype: scroll reveals, staggered entrances, page transitions and cart feedback, all limited to `transform` and `opacity`, with the first screen and checkout never delayed). The original rule, motion only in response to an action, was relaxed at the owner's request. `prefers-reduced-motion` is respected globally.

## Imagery

Product photos: square or 4:5, soft daylight, same pale surface, one product per frame for listings. Lifestyle images are used sparingly on the homepage only. Every image has meaningful alt text. Served as AVIF/WebP via `next/image` with reserved dimensions to avoid layout shift.

## Accessibility floor

WCAG AA contrast, 44px touch targets, visible keyboard focus, labels on every control, no information by colour alone, reduced motion respected, works at 200% zoom and at 320px wide.

## Review against the brief (what changed from the first draft)

The first draft was cream background, serif headlines and a clay accent, which is a common generated default. It became a cool limewash base with a deep enamel green action colour, taken from glazed cookware rather than from a template. Eyebrow labels, numbered sections and card grids were removed from the plan.

## Open items

- Phase B added the Efuabless logo (`public/brand/efuabless-logo.webp`, header and footer). The shop name "Efuabless Pot & Pan" is set once in `src/config/site.ts` and read everywhere, including SMS text.
- Final photography direction once sample product photos exist.

## Admin (shop manager)

Added in the admin redesign, phase A (frame only; each page is restyled in a later phase). The storefront does not use any of this.

- **Layout.** Navy sidebar (`--navy` to `--navy-deep`, 16.5rem) from 1100px; an icon rail (4.75rem, labels kept for screen readers) from 760px to 1099px; below 760px a bottom tab bar (Overview, Orders, Products, Stock, More) and a slide-in menu. The workspace is `--porcelain` with white cards, fluid up to 97.5rem.
- **Colour.** Added tokens: `--porcelain`, `--navy`, `--navy-deep`, `--on-navy-muted` and tints (`--enamel-tint`, `--brass-tint`, `--leaf-tint`, `--pepper-tint`) with `--brass-deep` for words on brass. Text pairs used for words all reach WCAG AA. Brass is the active-page marker and the count pill, never words on white.
- **Logo.** The logo is dark green, so on navy it sits on a white plate; the rail shows the 192px icon instead.
- **Shape.** The admin uses `--radius-card` (1rem) for cards and 0.625rem (`--radius-button`) for controls and links. This is deliberate: the "square corners" rule above is for the storefront.
- **Focus.** Rings are enamel on light and brass on navy (`.on-navy`, `.drawer-left`).
- **Numbers in the shell** (orders to prepare, needs attention, low or out of stock) come from the existing `admin_dashboard()` function and one product count (`src/lib/admin/shell-counts.ts`). They load after the page and show nothing if they cannot be read.
