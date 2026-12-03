# Design system: Kitchenware Store (working name)

Source of truth for the visual identity. Tokens live in `src/app/globals.css`; this file explains the choices.
Page-specific overrides, if ever needed, go in `design-system/pages/<page>.md` and win over this file.

**How this was produced.** Built from the `frontend-design` skill's process (plan, review against the brief, then build) and cross-checked against the `ui-ux-pro-max` rules and data files. The `ui-ux-pro-max` search script needs Python, which is not installed on this machine, so its CSV data was read directly rather than queried. Its e-commerce luxury suggestion (liquid glass, black and gold) was not adopted: it conflicts with the brief's ban on generic, effect-heavy styling.

## Principle

Product-first and tactile, like a well-lit shop counter. The memorable element is the photography standard: every product sits on the same pale surface, so the catalogue reads as one collection. Everything else stays quiet.

## Colour

| Token | Hex | Role |
|---|---|---|
| `paper` (limewash) | `#E9EAE4` | Page background |
| `surface` | `#F4F5F1` | Raised areas: cart, forms, filters |
| `ink` (cast iron) | `#22262A` | Text |
| `ink-muted` | `#565D58` | Secondary text |
| `line` | `#C9CBC2` | Decorative hairlines between content |
| `line-strong` | `#767C77` | Input and control borders |
| `enamel` | `#2F5D50` | The single action colour (buttons, links, focus) |
| `enamel-strong` | `#244A40` | Hover and pressed |
| `on-enamel` | `#F6F7F2` | Text on enamel |
| `brass` | `#A98B4F` | Decoration only: rules and small marks |
| `pepper` | `#B8402A` | Sale, low stock, errors |

Contrast on `paper` (computed): ink 12.6:1, ink-muted 5.6:1, enamel 6.2:1, pepper 4.6:1, line-strong 3.5:1. On `enamel`: on-enamel 7.0:1. `brass` is 2.7:1 and `line` is 1.4:1, so neither is used for text or for control borders. Light theme only: product photography is shot for a light surface, and a dark mode would double the testing for no customer benefit. Revisit if the client asks.

Colour never carries meaning alone: sale and stock states always include text.

## Typography

- **Display: Young Serif** (400). Headings and prices on feature moments. Sturdy and warm, suits kitchenware without looking like a template.
- **UI and body: Instrument Sans.** Everything else, including product names in listings.
- Sentence case everywhere. No all-caps labels, no single-word emphasis in headlines.
- Scale: body 16px / 1.55; heading 22px; title fluid 28 to 40px; display fluid 40 to 72px. Line length under 70 characters for body copy.
- Prices use tabular numerals so columns align.

## Layout

- Left-aligned. Asymmetric hero built around one large product photograph.
- Max content width 72rem, side gutters 20px (mobile) and 32px (tablet and up).
- Product grids are borderless: image on the paper surface, name and price beneath. No card shells, no shadows.
- One corner radius for everything: 2px for small controls, 4px for larger panels. No pill shapes except quantity steppers.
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

- Replace the working name, wordmark and palette if the client has brand assets.
- Final photography direction once sample product photos exist.
