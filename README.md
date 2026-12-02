## 0.8.17 · The Quill That Knows When to Stop

- Removes the duplicate paper rectangle layered over the paper already included in the original Little Scribe artwork.
- Tracks physical manuscript keys from key-down through key-up. A held key keeps the writing loop active without depending on OS/browser auto-repeat; the five-second idle timer begins only when the last held key is released.
- Releases held keys on window blur and document hide, preventing a lost key-up from leaving the companion writing indefinitely.
- Replaces the short fixed writing loop with a continuous, adjacent-pose motion through each cat's original chronological writing frames, including gentle randomized reversals to avoid an obvious repeated phrase.
- Anchors the lower desk and original parchment to a still sprite layer while the upper character poses animate, keeping the desk stable without redrawing or replacing the artwork.
- Keeps the 24-second sleep deadline measured from the final key release and adds regression tests for held keys, multiple simultaneous keys, focus loss, writing motion and duplicate paper removal.

## 0.8.16 · The Savekeeper

- Carries the GitHub shutdown-save callback fix into the release line and strengthens it with a latest-payload close loop.
- Serializes recovery-draft writes and DOCX saves through a FIFO persistence queue, preventing overlapping renderer persistence calls from racing the same manuscript metadata.
- Waits for queued persistence operations to drain before acknowledging Electron shutdown.
- Uses unique metadata temporary filenames and removes failed temporary writes, avoiding collisions on the former shared .tmp path.
- Adds queue tests for FIFO ordering, idle draining, and recovery after a failed Word save.

## 0.8.15 · The Steady Quill

- Splits each writing burst into a one-time pen-pickup gesture followed by a dedicated steady-writing loop, so the pickup is not replayed for every keystroke.
- Treats held-key repeats as continued typing activity without restarting the current sprite sequence.
- Keeps the desk anchored: the sprite-sheet composite no longer bobs vertically while writing, resting or sleeping.
- Puts the pen down after five seconds without typing and falls asleep after 24 seconds total inactivity.
- Rebuilds the companion dock as a compact, bordered wooden study that stays clipped inside the toolbar rectangle, with warmer timber, shelves, a tiny cat portrait and a lit hearth.

## 0.8.14 · The Recovered Manuscript

- Fixes a render-time scope error in the Little Scribe's initial sprite position that could stop the manuscript editor from opening.
- Adds a regression test that verifies the initial position is declared in component scope and remains available to JSX.

## 0.8.13 · The Fireside Scribe

- Restores the full original nine-frame kitten animation while the manuscript is actively being edited, using each companion's own frame cadence and stopping when typing pauses.
- Gives all seven cats explicit awake, blink and closed-eye sleep frames, so sleep no longer reuses an open-eyed resting pose.
- Shortens the sleep transition to 24 seconds of quiet, while keeping a gentle idle blink and breathing.
- Builds a compact library nook into the ribbon dock, with a tiny “M. Felis” cat portrait, bookshelves, a glowing fireplace and the original companion artwork.
- Keeps the single-sprite renderer, local editor-only keyboard handling and original WebP artwork intact.

## 0.8.12 · The Scribe Follows Your Keys

- Replaces the independent writing loop with one immediate sprite-frame advance per real manuscript key-down.
- Removes the double-layer opacity cross-fade, so the original kitten is rendered as one sprite with no frame ghosting.
- Ignores modifier shortcuts, held-key auto-repeat, navigation keys, and IME composition; paste and drop still wake the companion.
- Typing interrupts a page-fetch gesture immediately instead of being overwritten by its timer.
- Preserves all seven original kitten illustrations, the ribbon dock, page-fetch animation, and zoom-aware manuscript layout.

## 0.8.11 · The Living Little Scribe

- Keeps the seven original kitten illustrations and their transparent sprite sheets intact.
- Moves the Little Scribe into a permanent ribbon dock, independent of manuscript zoom and folio scrolling.
- Choreographs the existing artwork through varied continuous writing phrases with short cross-fades, idle blinking, sleep and waking.
- Gives the companion a paper-fetch gesture when a new folio is created, returning to its previous activity afterwards.
- Scales the complete manuscript folio stack and its measured height together, preserving a visible gap between sheets at every zoom level.
- Uses one bounded, reversible leaf-turn animation rather than competing page-turn sweeps.

## 0.8.10 · The Living Little Scribe and Quiet Parchment

- The Little Scribe keeps writing through natural pauses, settles into a gentle blinking idle, and falls asleep after a longer quiet spell. Typing wakes it immediately.
- A newly created folio wakes the companion and animates a fresh sheet arriving on its desk. The seven original chubby cat companions remain selectable.
- The writing loop uses a quicker, continuous frame cadence; idle and sleep are separate states with reduced-motion support.
- Cleaned up the parchment into a quiet, warm paper wash, removed the tiled dot grain and false inner header rails, and kept ruling attached to text lines.
- Added a zoom-aware outer frame so reduced-size pages remain centered instead of hugging the left edge.

## 0.8.6 · True Folios and the Herald Loading Seal

- Replaces the continuous repeating paper background with a separate parchment surface for every PaginationPlus folio. Each sheet receives its own border, side edges, shadow, and ruled-paper texture, aligned to the pagination engine's measured page-content heights.
- Keeps the existing editable ProseMirror content, page breaks, page headers and footers, saved page dimensions, and margin settings.
- Removes the one-page-only decorative frame from the outer manuscript wrapper so later folios are no longer left visually unfinished.
- Reworks the loading screen into a circular, layered Herald medallion. The square PNG is clipped and softly masked into the seal, with the background and orbit treatment returned to the themed palette.
- Preserves the stable Discord Rich Presence integration introduced in 0.8.5.

## 0.8.5 · The Centered Folio

- Rebalances the Crossroads title into three clear lines, centering only “the” while keeping the main copy left-aligned beside the faded Herald crest.
- Aligns folio navigation to the first writing line on the chosen page, rather than leaving the separator band in the middle of the viewport.
- Adds a Fit page control that computes a safe zoom from the live writing viewport without changing A4/Letter/A5 dimensions or margins.
- Keeps the editor's toolbar and manuscript in separate flex/scroll regions so the paper owns its vertical scroll.
- Replaces the missing @discordjs/rpc prerelease entry with the published @xhayper/discord-rpc 1.5.1 CommonJS client, updates the presence payload for ClientUser.setActivity, and explicitly includes/unpacks that module in the Windows app.
- Adds CI checks that resolve the installed Discord runtime entry file and exercise the updated presence payload.

## 0.8.4 · The Living Desk

- Blends the Herald crest into the Crossroads banner with a radial fade and screen blending, removing the visible square artwork tile.
- Improves manuscript paper typography, spacing, toolbar focus states, page navigation surfaces and per-theme paper treatments while preserving PaginationPlus page geometry.
- Makes Discord Rich Presence describe the current document type and title, with project, page and word counts beneath it; adds connection status, retry and an editable art-asset key.
- Adds tests for the activity payload, image-key fallback, renderer bridge and theme-specific writing surface.

# My Herald — the writer’s sanctuary

**Development milestone: 0.8.13 · The Fireside Scribe**

My Herald is an Electron desktop writing studio with a cozy mythic library interface, a Word-style rich-text editor, real local folders and `.docx` chapter files, recovery copies, version snapshots, and optional Discord Rich Presence.

## 0.8.0 · The Scriptorium visual overhaul

- Recasts the Crossroads as a dark, star-lit writing waystation with a parchment-and-gold visual language.
- Uses the animated Apollo lyre medallion in the brand and top rail, with a matching Apollo music hall.
- Adds the live Current Project desk, recent writings and direct project actions.
- Preserves the stable 0.7.5 manuscript editor and its established folio, page-turn, autosave and Word-file workflows while applying the new Scriptorium skin.
- Adds an editor lifecycle regression test so an editor variable cannot be referenced by a React effect before initialization.


## 0.8.2 · The Living Folio

- Gives the manuscript its own scroll viewport, textured parchment, ornamental folio edges and page seams.
- Reworks manual page breaks to insert a real break node and a fresh paragraph at the caret, then waits for pagination layout before moving to the next folio.
- Mounts a real page-turn leaf for forward and backward navigation.
- Uses the Herald crest in the sidebar, Crossroads welcome panel and loading screen; Apollo remains the animated lyre medallion in the upper rail and music hall.
- Adds an eight-frame Apollo medallion asset pipeline and automated tests for editor, page-turn, scroll and GIF workflows.
- Presents distinct atmosphere previews for Moonlit, Burgundy, Forest, Arcane, Aurora and the other writing themes.

## 0.8.3 · The Restored Folio

- Fixes the page-width regression by restoring PaginationPlus's left and right margins inside the physical paper box, so the page seam no longer extends beyond the sheet.
- Uses the committed Herald PNG consistently in the sidebar, Crossroads welcome panel and loading screen, with contain sizing so the crest remains visible and uncropped.
- Adds screenshot-driven regression checks for all three logo locations and the pagination margin geometry.

## 0.7.0 development milestone

This branch adds:

- **Apollo's Stand**: a local music station with a playlist for audio files you select. My Herald remembers file locations; it does not upload or duplicate your music.
- **The Auditorium**: an in-app local reader for PDF, EPUB, TXT and Markdown sources. Selected books remain on your device.
- A bespoke Apollo-and-lyre emblem, randomized decorative stars, gold hover states, compact controls for short/high-DPI work areas, and Ctrl+mouse-wheel zoom.
- A page-turn command that moves to the end of the manuscript and creates a fresh, empty folio. Ctrl+Enter still inserts a break at the caret. The page-break styling no longer applies the same break twice.
- Discord activity now includes the manuscript, project, folio count and word count. Discord's application heading and icon still need to be configured in the Discord Developer Portal; the activity title is not controlled by the Windows app name.

This is a **feature branch**, not a 1.0 release. The manuscript editor remains a continuous rich-text surface with manual folio breaks, not a fully isolated one-page-at-a-time journal editor. The folio count reflects explicit page turns, not automatic word-wrap pagination. These are known design limits to resolve before calling the writing experience complete.

## What is in this first desktop build

- Projects, nested subprojects and nested folders. Every folder opens into its own contents view; documents inside it open in the manuscript editor.
- A maximized Windows workspace with an optional immersive full-screen mode (`F11`, `Esc` to leave), a Hermes-inspired loading screen, responsive compact-window layouts and language drawn from roads, messages and waystations.
- Separate independent-writing shelves for poetry, short stories, fragments, journaling and research.
- Word-style editing: font family and size, bold, italic, underline, strike-through, font colour, highlighting, headings, text alignment, lists, block quotes, images, tables, hyperlinks, manual page breaks, horizontal rules, undo/redo, and find/replace.
- A4, Letter and A5 writing surfaces, with editable margins, zoom and line spacing. **New page** inserts a page break inside the open manuscript (also `Ctrl+Enter`), so the next page stays part of the same `.docx` file. Manual page breaks are carried into Word export and printing. The editor currently uses one continuous editing surface with visible page-break markers; automatic Word-style repagination into separate on-screen sheets is not yet implemented.
- Default writing font: **Segoe Script** for a flowing, handwritten feel. You can change the font per document or select text and apply a different font. Windows fonts such as Segoe Script should be available on a typical Windows installation; optional fonts such as Allura, Cormorant Garamond or Monotype Corsiva must be installed on the PC to appear exactly as intended in both My Herald and Word.
- Every chapter is a normal `.docx` file in your chosen library folder. Word can open it independently.
- A companion `My Herald Data` folder keeps editor metadata, fast recovery drafts, and up to 25 Word snapshots per document. It is kept out of the My Herald navigation tree, but remains a normal folder so Google Drive mirroring can synchronize it too. The visible `.docx` remains the actual manuscript file.
- Recovery draft autosaves after a short pause. The Word `.docx` file is refreshed about five seconds after typing pauses and on explicit Save / application close. The status bar distinguishes a saved recovery copy from a fully written Word file.
- Recover writing from the **Lost & Found**, permanently remove items there when you are certain, browse version history, import Word documents, export a copy, and open the library in Windows File Explorer.
- Optional Discord Rich Presence: **Bleeding onto the parchment**, with the current chapter, project and word count. Discord’s visible `Playing …` title comes from the application name set in the Discord Developer Portal.

## Build the Windows installer

This source package does **not** contain a precompiled `.exe`. The current build environment is Linux and cannot produce or verify the Windows NSIS installer here. The project includes a Windows build script and a GitHub Actions workflow so the `.exe` can be built on a Windows machine or Windows CI runner.

### Easiest local build

1. Install Node.js 24.17 or newer (LTS recommended).
2. Extract this folder somewhere writable.
3. Double-click `BUILD-WINDOWS.bat`.
4. When it finishes, look in `release` for `My-Herald-Setup-0.3.0.exe`.

The first build downloads application dependencies, so it requires an internet connection. After installation, My Herald runs as a normal Windows desktop app; Node.js is not needed to use the installed app.

### Build using GitHub Actions

1. Create an empty GitHub repository and upload the contents of this folder to it.
2. Open the repository's **Actions** tab.
3. Select **Build My Herald for Windows** and choose **Run workflow**.
4. Download the `my-herald-windows-installer` artifact from the completed run. It contains the generated `.exe` installer.

## Windows security warning and code signing

The current installer is built successfully but is not yet digitally signed. Windows SmartScreen can therefore show an “unrecognized app” warning. This is not a special failure in My Herald; it is Windows warning users about a new unsigned download.

For public distribution, use a trusted Authenticode signing identity and keep it consistent across releases. The GitHub Actions workflow is prepared to read these repository Actions secrets when they are configured:

- `WIN_CSC_LINK`: base64-encoded PFX code-signing certificate
- `WIN_CSC_KEY_PASSWORD`: the certificate's password

Do not commit a certificate or password to the repository. Store them only under **Settings → Secrets and variables → Actions**. A trusted OV code-signing certificate is the conventional route for a private/commercial Windows desktop app. Microsoft currently lists OV certificates as typically costing about $150–300/year, with publisher reputation still needing to build. EV certificates no longer bypass SmartScreen on first download. Microsoft's Artifact Signing service may be an option for eligible organizations; individual availability is currently more limited. If the project is made open source and meets its eligibility rules, the SignPath Foundation may offer a free signing path.

Another distribution route is a Microsoft Store MSIX package: Microsoft re-signs accepted Store MSIX packages, which avoids SmartScreen download prompts. That is a different package and publication flow from this NSIS `.exe`.

## Where your writing is stored

By default, My Herald creates:

`C:\Users\<you>\Documents\My Herald`

Inside it, your real `.docx` manuscripts and folder hierarchy are visible in Windows File Explorer. My Herald also creates a `My Herald Data` folder for recovery and history data. It is separate from the manuscripts so the Word documents remain independently usable. Do not delete this folder if you want to retain version history and My Herald-specific recovery state.

You can choose another folder in **Settings → Your library location**. For Google Drive, install Google Drive for desktop, set My Drive to **Mirror files**, and choose that mirrored local folder as the My Herald library location. Mirrored files remain stored on your computer and are available offline as well as in Drive. Drive will then synchronize the actual DOCX files and project folders. Avoid editing the same `.docx` in Word while it is still open in My Herald, and avoid simultaneously editing the same document on two computers. Close the page in My Herald before external editing, then reopen it so the newer Word file can be detected and imported. Wait for Drive to finish syncing before switching devices.

Recommended: keep the library on a local drive and use Google Drive mirroring as an additional copy. Cloud sync is not a substitute for a versioned backup.

## 0.7.5 The Living Folio

- Replaces the single-folio show/hide simulation with continuous, auto-reflowing pages using the MIT-licensed `tiptap-pagination-plus` extension.
- Retains explicit blank-page insertion at the cursor, page navigation, page count, paper sizes, margins, orientation and zoom controls.
- Adds eight distinct palettes, including Burgundy, Amethyst, Sapphire and a light Ivory theme; key surfaces recolour across the dashboard, toolbars, sidebar, reader and Apollo music hall.
- Adds a connected constellation and occasional shooting star to the folio navigation rail.
- Gives the Auditorium an open-book glyph and makes Apollo's playing gesture visible through animated hand and string glints.

## 0.7.4 Golden Hour visual polish

- Apollo's Stand uses the Apollo-and-lyre medallion across the topbar and music hall.
- The topbar portrait has a slow halo circuit, passing gold glint, string shimmer and animated sparks while playback is active.
- Navigation, toolbar controls, folio buttons and library actions receive a travelling gold-leaf shimmer on hover.
- Constellation points twinkle at randomized positions on each launch.
- The frame, ambient glow and Apollo music hall respond more distinctly to Moonlit, Burgundy, Forest and Ink palettes.
- Motion respects the Windows reduced-motion preference.

## Discord Rich Presence setup

1. Open https://discord.com/developers/applications and select the application whose ID you saved in My Herald.
2. Set its application name to **Bleeding onto the parchment**. This is the text Discord uses after `Playing`.
3. Upload `assets/my-herald-logo.png` as the application icon so Discord no longer shows a question-mark placeholder.
4. In **Rich Presence → Art Assets**, upload the same emblem as a large image asset with the key `herald`.
5. Copy the Application ID into **My Herald → Settings → Discord Rich Presence**, save, and keep the Discord desktop client running.

When a manuscript is open, My Herald sends `Bleeding onto the parchment` as the activity detail, followed by the active chapter, word count and project. The compact profile card may show only the application name; open the activity details to see the chapter information. Rich Presence works in the packaged desktop app with Discord open, not in a browser preview.

## Important document compatibility notes

My Herald writes `.docx` files which can be opened in Microsoft Word. It also stores the editor's Tiptap document model in the companion data folder so My Herald can reopen the content with its editor features. DOCX conversion is not a perfect clone of Word's layout engine: some advanced Word features (complex section layouts, tracked changes, floating shapes, intricate headers/footers, macros and certain embedded objects) may not round-trip perfectly. Always keep backups of important manuscripts.

The editor shows a sheet-sized writing surface and supports explicit page breaks. The **New page** command adds a real break to the same manuscript, and Word export/printing honor it. The editor does not yet automatically reflow text into separate visible page panels the way Microsoft Word does. That pagination engine remains a future improvement; the current continuous editor and page-break command should not be mistaken for full Word pagination.

## Tech notes

- UI: React + Tiptap / ProseMirror.
- Desktop shell: Electron with context isolation and a restricted preload bridge.
- DOCX conversion/import: `html-to-docx` and `mammoth`.
- File storage: normal filesystem `.docx` and folders, with local sidecars and snapshots.
- Installer: electron-builder NSIS target.
