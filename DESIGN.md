# Bookmark Vault Design Direction

## Design Read
Reading this as: Mobile-first Personal Digital Library PWA for individual users, in a bright tactile cloud-vault style modeled on `design.png`, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Dials & Levers
- **ENERGY 2 (Balanced):** Crisp, welcoming utility with two distinct gradient hero surfaces (`Bookmark Vault` Blue and `Google Drive` Violet) anchoring an otherwise calm light or dark canvas.
- **RHYTHM 2 (Consistent with intentional breaks):** Dual hero cards at the top establish vault and cloud status, followed by a 2x2 (4-up on desktop) warm-amber folder category grid, and concluding with a scannable vertical list of saved bookmark rows.
- **MOTION 1 (Hover and active feedback only):** Subtle 150ms hover, tap press (`active:scale-[0.98]`), and focus ring transitions without perpetual pulses, floating animations, or page-wide staggered reveals.
- **One focal point per screen:** Home prioritizes the dual Vault & Drive hero cards; Browse/Folder views prioritize the summary hero card and filtered bookmark stream; Detail views prioritize the asset preview and primary open/download action.
- **One deliberate accent:** Folder Gold (`#F59E0B` / `#FACC15`) used exclusively for the warm two-tone folder glyphs and storage/library progress bar fill, echoing `design.png`.

## Color Palette (WCAG AA Verified)
- **Core Neutral Base (Light):**
  - Canvas: `#F4F7FC`
  - Card Surface: `#FFFFFF`
  - Recessed Surface: `#EEF3FA`
  - Border: `#DCE4F0`
  - Text Primary: `#0F172A` (16.63:1 on canvas)
  - Text Secondary: `#475569` (7.06:1 on canvas, 7.58:1 on white)
- **Core Neutral Base (Dark):**
  - Canvas: `#0B1120`
  - Card Surface: `#131C2E`
  - Recessed Surface: `#1B2740`
  - Border: `#253352`
  - Text Primary: `#F8FAFC`
  - Text Secondary: `#94A3B8` (6.36:1 on card, 7.34:1 on canvas)
- **Core 1 - Vault Blue (Primary Brand & Navigation):**
  - Solid Interactive: `#1D5FD6` (5.74:1 with white text)
  - Hero Gradient: `linear-gradient(145deg, #286BE0 0%, #1D5FD6 55%, #184FC2 100%)` (worst-spot white contrast 4.92:1 PASS)
- **Core 2 - Drive Violet (Dedicated exclusively to Google Drive hero card & sync identity):**
  - Hero Gradient: `linear-gradient(145deg, #6554D9 0%, #5B4AD1 60%, #4E3DC2 100%)` (worst-spot white contrast 5.49:1 PASS)
- **Deliberate Accent - Folder Gold:** `#F59E0B` / `#FACC15`
- **Semantic Statuses (always paired with text + icon):**
  - Success: `#15803D` (5.02:1 on white) / `#4ADE80` (dark)
  - Warning: `#B45309` (5.02:1 on white) / `#FBBF24` (dark)
  - Error: `#DC2626` (4.83:1 on white) / `#F87171` (dark)

## Typography
- **Typeface:** `Plus Jakarta Sans` (`next/font/google`, weights 400, 500, 600, 700, 800). Chosen for its open counters and rounded geometric warmth that matches `design.png` better than sterile system defaults, while keeping dense URLs and filenames easy to scan.

## R-31 Written Decisions (One Line Per Decision)
- **Why this color palette:** `#F4F7FC` and `#FFFFFF` create crisp card separation while Vault Blue (`#1D5FD6`) and Drive Violet (`#5B4AD1`) distinguish local library metadata from Google Drive storage just like `design.png`.
- **Why this layout:** Mobile uses a thumb-friendly bottom navigation bar with a central `+` Add squircle and `pb-28` safe clearance, expanding into a 256px left sidebar and max-width container on desktop so single-hand mobile ergonomics translate cleanly to wide screens.
- **Why this typography:** `Plus Jakarta Sans` provides clear numeric/heading hierarchy for greetings, folder counts, and URL domains without needing monospace gimmicks.
- **Why this spacing:** A 4px base grid with 16px mobile / 24px desktop horizontal gutters and compact 12px-16px card gaps keeps dual hero cards, 2x2 categories, and recent items scannable above the fold.
- **Why use cards:** Solid rounded cards (`16px` radius for standard cards, `22px` for hero cards, `12px` for inputs/buttons) establish clear elevation hierarchy; shadows are reserved strictly for the two hero cards and central `+` Add button.
- **Why these icons:** Custom two-tone warm-amber Folder SVGs with corner type badges give Links, Images, Files, and Favorites immediate visual recognition modeled on `design.png`, paired with Google Drive's tricolor mark on the Drive card and crisp UI glyphs for controls.
