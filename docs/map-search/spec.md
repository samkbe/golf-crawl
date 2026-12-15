# Map search for Texas tee times: handoff spec

Screens: see the `screens/` folder next to this file (01–06 are the mockups, 07 is this spec as an image).

Mobile-first redesign of the ATX Tee Times search. Match the current look: shadcn components, Geist, the forest-green primary and the warm off-white background. Design canvas (screens): https://claude.ai/artifact/XtLgysDf8AnVCU3USrjuhe

PR #50 (branch `claude/project-thread-zk5w2y`) is a working prototype of an earlier version. It already has `app/data/locations.ts` (course coordinates + city presets), `app/lib/geo.ts`, `app/lib/searchParams.ts` and a working MapLibre map. Start from it and change the layout to match this spec.

Only the 19 Austin-area courses exist today. Do not add scrapers. Other cities show an honest "no courses here yet" state.

## Screens
1. **Search (phone):** 56px header (logo left, "Texas" state pill right). Map fills the next ~430px with city chips over its top (locate icon, Austin, San Antonio, Dallas, Fort Worth, Houston; horizontal scroll). A white bottom sheet (20px top corners) overlaps the map bottom by ~14px and holds: "Within **35 miles** of Austin" + slider (5–100 mi); "When" date chips (Today, Tomorrow, next Sat, Other); a courses row ("19 courses in range · Edit ›"); full-width "Find tee times" button.
2. **Courses in range:** sheet over the map. Back button, "18 of 19 courses", "Within 35 mi of Austin · closest first", "Select all". Rows: checkbox, course name, "City · N mi". Unticked course dot turns grey. Button: "Find tee times at 18 courses".
3. **Pick a date:** dimmed search screen with a calendar sheet. Past days disabled, today outlined, selected filled green. Button: "Use Saturday, Dec 19".
4. **City with no courses yet (Dallas):** courses row is replaced by a dashed card: "No Dallas courses yet. We only check Austin-area courses right now. More Texas cities are on the way." + "Show Austin instead" link. Button disabled: "No courses in this circle".
5. **Results (phone):** summary bar "Austin · 35 mi · Sat, Dec 19 · Edit" (returns to search); "42 tee times so far / Checked 14 of 18 courses" + thin progress bar; filter chips (time, price, players, sort; active chip uses the primary tint). Tee-time cards: time, course, "City · N mi · N spots", price, outlined "Book" button. Replaces the sideways-scrolling table on phones.
6. **Desktop (md and up):** 400px left column (map 380px tall + controls card), results on the right using the existing table with "City · N mi" under the course name.

## Colors and type
| Token | Value | Use |
|---|---|---|
| `--primary` | `#27593B` (`hsl(144 39% 25%)`) | Buttons, active chips, slider, circle, course dots |
| Primary hover | `#1F4A31` | Hover/pressed |
| Primary tint (new) | `#EAF1EC` | Selected date chip, active filter chip |
| Track (new) | `#D3DED7` (`bg-primary/20`) | Slider and progress track |
| `--background` | `#F9F7F3` (`hsl(40 33% 97%)`) | Page, courses row, empty card |
| Card / sheet | `#FFFFFF` | Sheet, panels, cards |
| `--border` | `#E5E5E5` | Chips, buttons, cards |
| Muted text | `#6B6B6B` | Secondary text (darker than `#737373` for 4.5:1 contrast) |
| Excluded dot | `#A3A3A3` | Course in circle but unticked |
| Out-of-range dot | `#D4D4D4` | Course outside circle |

Type: Geist (already loaded). 15px body, 13px secondary, 18px sheet titles, 16px/600 buttons. Chips 12px radius, sheet 20px, tap targets ≥ 44px.

## Components
| Piece | Build with | Notes |
|---|---|---|
| Map | `maplibre-gl` + `https://tiles.openfreemap.org/styles/liberty` | Client only. GeoJSON circle (12% primary fill, 2px dashed outline) and course dots colored by status; labels from zoom 9 (`Noto Sans Regular`). No rotation/pitch. Zoom buttons bottom-right. Keep compact attribution |
| Center pin | Draggable `maplibregl.Marker` | 22px green dot, 4px white ring |
| Radius handle | Draggable `maplibregl.Marker` on the circle's east edge | 28px white circle, green border, ‹› icon, "35 mi" pill above it |
| City chips | `<button aria-pressed>` | Styled like `CourseProgress` chips |
| State switcher | `Popover`/`DropdownMenu` | Texas only for now |
| Radius slider | shadcn `Slider` | 5–100, step 1 |
| Date chips | `ToggleGroup` (single) | "Other" opens the calendar |
| Calendar | shadcn `Calendar` in a sheet (phone) / `Popover` (md+) | |
| Course list | shadcn `Checkbox` + `Label` | Closest first |
| Results | New `TeeTimeCard` (phone), existing `TeeTimeTable` (md+) | |
| Filters | Chips opening a `Popover` with the existing sliders | |

## Interactions
- City chip: move circle to city center, set its default radius, fit map to circle (24px padding).
- Drag pin or tap empty map: move circle; chip un-highlights; label says "of the pin".
- Drag handle or slider: resize live; dots recolor; count updates.
- Tap a course dot: popup with its name.
- Near me: geolocation, then fit. If denied, toast and change nothing.
- Find tee times: existing `POST /api/tee-times` with the date + ticked keys. No date yet: open the date sheet instead of erroring.
- Every change updates the URL with `history.replaceState`.

## URL parameters
| Param | Example | Meaning |
|---|---|---|
| `near` | `near=austin` | Preset city; unknown falls back to Austin |
| `lat`, `lng` | `lat=30.52&lng=-97.65` | Exact center; wins over `near`; 4 decimals |
| `radius` | `radius=25` | Miles, clamped 5–100; default is the city's preset |
| `date` | `2026-12-19`, `today`, `tomorrow` | If valid, search runs on page load; past dates ignored |
| `exclude` | `exclude=lions,riverside` | Course keys to leave out |

atxteetime.org should 301 to `/?near=austin` on the new domain (`redirects()` in `next.config.mjs` matching that host, or a Vercel domain redirect).

## Data model
`app/data/locations.ts` (browser-safe, no scraper imports): `CourseLocation { key, title, city, state, lat, lng }` and `Region { slug, label, state, lat, lng, radiusMiles }` grouped under `STATES.TX`. `key` must match `app/courses.ts`. Adding a course = scraper + one line here. Adding a state = one entry in `STATES`.

## Done when
- Works one-handed at 390px; tap targets ≥ 44px; no sideways page scroll on phones.
- `/?near=austin` opens on Austin, 35 mi, no search running. `/?near=austin&date=tomorrow` searches on load.
- Pin, handle and slider update circle, count and URL without lag.
- Other cities show the empty state, not an error.
- Controls still work if geolocation is denied or map tiles fail.
- Lint and build pass; no new API keys or env vars.
- PR explains the changes in plain language.
