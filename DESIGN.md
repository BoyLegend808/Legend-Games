# Legend Games — Design System Specification (`DESIGN.md`)

## 1. Visual Identity & Aesthetic Direction
- **Theme**: Near-black editorial storefront with a vivid green brand accent.
- **Appearance**: Dark mode is the default; persistent light mode keeps the same forest-green accent on a soft, tinted neutral canvas.
- **Core Mood**: Confident, culture-led, direct, and trustworthy.
- **Design Philosophy**: Oversized display headlines, real product imagery, thin dividers, and a single-page quote builder. Keep the interface editorial rather than neon or effect-heavy.

---

## 2. Design Tokens

### Color Palette (Dark Theme — Default)
- **Backgrounds**:
  - App Canvas: `#080a0f` (Near-black)
  - Surface: `#0b0e13`
  - Elevated Cards: `#0c1015` / Hover: `#11171c`
  - Input Fields: `#0b0e13`
- **Brand Accents**:
  - Primary Green: `#0dbb8d` / Hover: `#13c99a`
  - Legacy Orange and Gold: retained for admin-only indicators; public storefront badges use the primary green.
  - Success Green: `#10b981` (Success states)
  - Alert Red: `#ff3d00` (Alert states)
  - WhatsApp Green: `#25d366`
- **Text & Typography**:
  - Primary Text: `#f3f5f7` (Primary text)
  - Secondary Text: `#a1a7b2` (Secondary text)
  - Muted Text: `#737d89` (Muted metadata)
  - Public storefront headline and body font: `'Outfit', sans-serif`, self-hosted and preloaded for the Framer-aligned editorial experience.
  - Admin display font: `'Russo One', sans-serif`
  - Technical Labels: `'Chakra Petch', sans-serif`
  - Admin body font: `'Plus Jakarta Sans', sans-serif`
  - Font Delivery: Self-hosted Outfit, Russo One, Chakra Petch, Plus Jakarta Sans, and JetBrains Mono avoid network-dependent font changes.
  - Numerics: `font-variant-numeric: tabular-nums` for all prices, specs, and counters.

### Elevation & Borders
- **Borders**: Hairline dividers, typically `rgba(255, 255, 255, 0.10)`; avoid nested card outlines.
- **Shadows**:
  - `sm`: `0 1px 3px rgba(0, 0, 0, 0.35)`
  - `md`: `0 4px 12px rgba(0, 0, 0, 0.45)`
  - `lg`: `0 12px 28px rgba(0, 0, 0, 0.55)`

---

## 3. Motion & Animation Standards
- **Standard Transitions**: `cubic-bezier(0.16, 1, 0.3, 1)` (Smooth decelerated feel).
- **Duration**: `150ms` for micro-interactions, `200ms` for standard transitions, `250ms` for major state changes.
- **Haptic Touch**: `transform: scale(0.97)` on `:active` for all buttons, chips, and cards.
- **Subtle Animations**: Minimal pulse effects on trust indicators, clean hover states without excessive glow.

---

## 4. Editorial Storefront Guardrails
1. **Avoid Gaming Clichés**: No cyan glow, flashy gradients, or noisy effects; use the green accent sparingly.
2. **Never Use Excessive Effects**: Remove glow effects, gaming animations, and over-the-top hover states.
3. **Clean Typography**: Use standard case for headings, avoid excessive uppercase and letter-spacing.
4. **Minimal Borders**: Use thin dividers instead of thick gaming borders.
5. **Professional Spacing**: Use standard padding/margins, avoid excessive whitespace.
6. **Consistent Navigation**: Maintain the same clean navigation style across desktop and mobile devices.

## 5. Site-Wide Application
- All public storefront routes load `shared/fluffy-theme.css` after their page stylesheet so navigation, controls, surfaces, and responsive quote treatment stay consistent.
- Shared navigation uses a restrained wordmark, four primary destinations, an Ogbate, Enugu location strip, and a mobile tab bar.
- A catalog health badge distinguishes the local catalog from a live Supabase connection; `/` focuses the first visible search field.
- Confirm public handover venues per request on WhatsApp; do not list unverified locations.
- Preserve each route's existing content, catalog data, and request flow; the shared layer is visual only, except for reflecting the existing cart count and estimate.
- The admin workspace remains a separate operational interface and does not inherit storefront navigation.

## 6. Framer-Aligned Storefront
- Public pages use Outfit, a dark editorial canvas, thin dividers, restrained green actions, and the Ogbate, Enugu location.
- The home page preserves the reference's large photographic hero, numbered setup sequence, sticky itemized quote, and oversized LEGEND footer wordmark.
- The setup builder reflects current console, selected games, storage, wrap, and accessory prices in Naira; final inventory and meetup details remain a WhatsApp-confirmed quote.
- Scroll reveals and anchor movement must respect reduced-motion preferences. Interactive controls keep visible focus states and at least 44px touch targets.
- Use text labels and product photography rather than decorative generated-looking icons.