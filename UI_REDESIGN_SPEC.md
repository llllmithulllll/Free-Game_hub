# GamePal UI Redesign Handoff

**Purpose:** This is the product and interaction specification for redesigning the GamePal interface while preserving its existing behavior. Give this file to a UI designer or UI-generation tool together with the current source tree. The source code remains the authority for implementation details; this document describes the flows and contracts the new UI must retain.

**Mobile implementation update (2026-12-04):** The supplied `gamepal_console_grade_tactile_gaming.tsx` is a visual reference, not a drop-in native component. The current branch applies its compact search-first store, artwork hero, horizontal shelves, floating dock, and rounded card language to Android/mobile screens while retaining real IGDB/GamerPower/Firebase flows. Web redesign is deferred. Home's mobile GamePal logo and “Discover games” heading were removed at the owner's request. Each home game appears in one shelf; View all still filters by genre.

**App:** GamePal · Expo + React Native + Expo Router · Android and responsive web (iOS is configured)  
**Current feature branch:** `codex/gif-avatars-worker-icons`  
**Last updated:** 2026-11-20

## Non-negotiable redesign rule

Change presentation, layout, and interaction feedback without replacing the existing data, auth, routing, filtering, and service logic. Prefer keeping each route's screen logic and handlers, then refactoring visual pieces into components. Do not replace Firebase/API calls with mock data or hard-coded sample lists. Preserve loading, empty, error, and success states as first-class screens.

Before moving a control, find its current handler/state in the listed route. Keep its action connected. If a redesign requires a new behavior, implement it as a separate deliberate change and verify its Android and web behavior.

## Product intent

GamePal helps players discover and track games, find free offers, organize a library, check whether a PC can run a game, and connect with friends. It should feel like a polished game storefront on desktop and a fast, touch-first game companion on mobile. Use game artwork and clear hierarchy; keep navigation predictable and controls reachable. Avoid dark-only assumptions: all screens, dialogs, cards, chips, and forms must work in Light, Dark, and Auto modes with each accent palette.

## Route and navigation map

```mermaid
flowchart TD
  Start[App launch] --> Auth{Signed in?}
  Auth -->|No| Login[Login]
  Login -->|Create account| Signup[Signup]
  Login -->|Email or Google success| Gate{Profile complete?}
  Signup -->|Email verification| Login
  Auth -->|Google or existing session| Gate
  Gate -->|Missing name, username, or DOB| Edit[Complete profile]
  Edit --> Preferences[Choose game preferences]
  Gate -->|No preferences| Preferences
  Preferences --> PC[Optional PC setup]
  PC --> Tabs[Main app]
  Gate -->|Ready| Tabs
  Tabs --> Home[Home / Store]
  Tabs --> Giveaways[Giveaways]
  Tabs --> Friends[Friends]
  Tabs --> Profile[Profile]
  Home --> Details[Game details]
  Giveaways --> MyGames[My Games]
  Profile --> MyGames
  Profile --> EditProfile[Edit profile]
  Profile --> Appearance[Appearance]
  Profile --> PCSettings[PC compatibility]
  Friends --> FriendProfile[Accepted friend's profile]
```

### Main navigation

- Four main destinations: **Home**, **Giveaways**, **Friends**, and **Profile**.
- On mobile, tabs appear at the bottom with icons and support horizontal swipe between tabs. The selected icon has a subtle upward tilt.
- On wide web (768 px and wider), tabs appear in a top navigation bar; horizontal pager swiping is disabled so desktop scrolling and clicks remain predictable.
- Preserve deep links and back behavior. Details, My Games, Edit Profile, Appearance, PC Compatibility, and Friend Profile are secondary routes opened from the relevant main screen.
- The Home tab is labeled **Store** on wide web and **Home** on mobile.

## Screen-by-screen requirements

### 1. Login — `app/login.tsx`

- Email and password fields, show/hide password control, Login action, Google sign-in action, and link to Signup.
- Reject empty credentials; require verified email for email/password users and explain verification failures.
- Google sign-in uses Firebase Auth. If an account is new/incomplete, continue to profile completion and preference onboarding; don't send the user directly into the app without required profile fields.
- Keep authentication errors visible and recoverable; do not hide the form behind a permanent loading state.

### 2. Signup — `app/signup.tsx`

- Collect full name, username, email, date of birth, password, and confirm password.
- Show live password requirements: at least 8 characters, at least one letter, and at least one number. Enforce them on submit and show a clear mismatch/validation result.
- Show age derived from DOB when valid. Under-18 accounts keep sexual-content filtering on.
- Email registration sends verification and returns the user to Login; preference onboarding must not flash during the transient Firebase registration session.
- Also offer Google sign-in. Google accounts complete any missing display name, username, and DOB through the profile-completion route.

### 3. Preference onboarding — `app/preferences.tsx`

- Multi-select genre preferences: Action, Shooter, MMORPG, Racing, Sports, Strategy.
- Save selections to the signed-in user's preferences, then continue to optional PC setup.
- Empty selection is currently allowed by the screen; don't silently change that contract without updating validation and copy.

### 4. Optional PC onboarding — `app/pc-compatibility.tsx?onboarding=1`

- User may save PC details or skip with **Later**. Completion enters the main tabs.
- Do not make a PC profile mandatory for browsing.

### 5. Home / Store — `app/(tabs)/index.tsx`

- Discover games using the RAWG catalog. Include a clear search field, refresh action, and filter action.
- Web desktop: storefront layout with a featured game hero, aligned filter sidebar, and horizontally scrollable shelves by genre (Action, Adventure, Racing, RPG, Shooter, Strategy, Simulation, Sports, Puzzle, Fighting, plus available catalog genres). **View all** applies the corresponding genre filter to the main game results.
- Mobile: compact, touch-friendly discovery layout; keep filters accessible without a permanently consuming desktop sidebar.
- Search games by title; remove platform suffixes before catalog lookup where relevant. Search results should show selectable related catalog matches, not open an unrelated game automatically.
- Filter by genre, tags, and platforms; support combined selections, Apply, and Clear. Show active filter count/state.
- Pull-to-refresh and refresh button request fresh game discovery. Keep pagination/reload behavior and avoid showing the same small set on every visit.
- Apply the user's genre signal/order and sexual-content filter. Under-18 users must not see sexual-content titles. Preserve the safe filtering behavior for unknown profile/preference state.
- Tapping a game card/hero opens Game Details with the correct RAWG ID.
- Preserve real loading, retry/error, no catalog results, no filtered matches, and offline/cache behavior. Never render empty genre shelves as large blank blocks; omit empty shelves or show a compact explanation.

### 6. Game Details — `app/details.tsx?id=RAWG_ID`

- Game artwork hero/backdrop, title, genres, Share action, and clear Back action.
- Library status options: **To Play**, **Playing**, **Completed**. Save the selected status to the user's library.
- Sections include screenshots, player sentiment, game description, available PC system requirements, app reviews, and Reddit community links when returned by the data services.
- Signed-in users can write a review; reviews are stored under that game's Firestore review collection and can appear on friend profiles.
- The user's content filter applies here too. If a title is blocked, explain that it is hidden by their filter and offer navigation back to Profile settings.
- Details may be entered from a library claim after a conservative RAWG match; never silently open a weak/ambiguous title match.

### 7. Giveaways — `app/(tabs)/free_now.tsx`

- Load offers from GamerPower. Search offers, filter by platform, and open/close the filter controls.
- Visually divide offers into **Games**, **DLC & Loot**, and **Other offers**. Keep each offer's title, platform, artwork/details as available, Claim/Open action, and Claim state. Share must remain inside the card on narrow phones.
- Claiming stores the offer in the user's library with a type so DLC can be separated from other offers.
- Include giveaway notification controls: enable/disable alerts; choose multiple platforms and multiple offer types; save selection. Platform examples currently supported are listed in `GIVEAWAY_ALERT_PLATFORMS` in the route. Alerts are checked while the app is active, not guaranteed background push delivery.
- Preserve cached results, timeout/error/retry, loading, and “No giveaways match right now” states. Do not leave an indefinite spinner if GamerPower fails.
- Respect age-related filtering for sexual-content offer titles.

### 8. Friends — `app/(tabs)/friends.tsx`

- Search players by username; search public profile documents, not Firebase Auth accounts.
- Show player avatar/fallback, display name, username, and relationship state. Actions include Add, Accept, dismiss/remove request, and View where applicable.
- Distinguish incoming requests, sent requests, and accepted friends. Show empty, loading, no-match, and Firestore permission errors with useful recovery copy.
- There is a toggle for friend-request alerts. Respect the device notification permission state.
- Legacy users only become searchable after their account has opened Friends in the updated app and created/backfilled its public profile; preserve explanatory copy when needed.
- Accepted relationship is required before opening another user's full profile or contact links.

### 9. Friend Profile — `app/friend-profile.tsx?uid=USER_ID`

- Only accessible for accepted friends. If relationship is missing/pending or profile is unavailable, show an explanation and Back to Friends.
- Show optional animated/photo avatar, display name and username, then Contact, Game Library, and Reviews sections.
- Discord and Signal are external contact options. Contact details are shared with accepted friends only; Discord may use a user ID/profile link or display handle; Signal uses the saved Signal link. Do not add in-app chat or expose contact details publicly.
- Group library entries into Playing now, Want to play, Completed, and Claimed. Show empty groups/sections gracefully.
- Apply the viewing user's sexual-content filter to visible friend games/reviews.

### 10. Profile — `app/(tabs)/profile.tsx`

- Profile summary: optional photo/GIF, display name/username, and library counts. Keep text contrast in both light and dark modes.
- **My Games** is a wide, obvious library card that opens the dedicated route, even when the library is empty.
- Account/settings areas include Edit Profile, Appearance, PC Compatibility, notification/content preferences, game preferences, and sign out. Preserve current rows and actions in the Profile route; inspect handlers before reorganizing them.
- Sexual-content filtering control is visible and theme-colored. Under-18 users cannot turn off the restriction; adults can change it.
- Appearance has a dedicated submenu (not a giant full settings page embedded in Profile): Light, Dark, Auto, and accent palette selection. The bulb shortcut in Profile cycles modes as currently implemented; keep its state label/icon understandable.
- Keep any modal/dialogs used for changing preferences themed, dismissible, and accessible.

### 11. My Games — `app/my-games.tsx`

- Always open the page, including for an empty account. Empty state offers navigation to Home and Giveaways.
- Show horizontal status filters with counts: **All**, **Playing**, **To Play**, **Completed**, **Claimed Offers**, **Claimed DLC**.
- Render saved entries as wide, readable cards with title/artwork/platform/status. Tap opens relevant details. Claimed offers use conservative title matching against RAWG and can show a no-safe-match message rather than opening a wrong game.
- Actions let a user move an entry to Playing, Completed, or To Play, or remove it. Keep confirmation/recovery behavior for removal.
- Claimed DLC remains distinct from other claimed offers; do not collapse them into a generic Claimed filter in the redesigned UI.

### 12. Edit Profile — `app/edit-profile.tsx`

- Dedicated page opened from Profile. Editable display name, username, date of birth, optional profile picture/GIF, Discord username/ID, and Signal link.
- Avatar is optional. Users can choose/change/remove an uploaded JPEG, PNG, WebP, or animated GIF; don't require an avatar to save or continue.
- Validate username format, DOB, Discord ID when supplied, and Signal link when supplied. Under-18 status affects sexual-content filtering.
- Social links are private and only shown to accepted friends. Save to Firebase profile documents using existing service helpers.
- In first-time completion mode, do not allow accidental navigation back into an unusable/incomplete account state. After save, continue to Preferences.

### 13. Appearance — `app/appearance.tsx`

- Display mode: **Auto** (device appearance), **Dark**, **Light**.
- Accent palettes: **Classic**, **Xbox**, **PlayStation**, **Nintendo**, **Neon**, **RGB**. The palette changes accents and matching platform marks, not the light/dark surface choice. RGB gently cycles accents.
- Keep theme selection persisted locally. Apply it to cards, text, icons, switches/sliders, dropdowns, dialogs, loaders, errors, and navigation.
- Platform marks/background animations are decorative, low contrast, never block touch input, and respect reduced-motion settings.

### 14. PC Compatibility — `app/pc-compatibility.tsx`

- Choose **Laptop** or **Desktop**, search/select GPU and CPU from FPSHQ related matches, enter RAM, choose resolution and preset, then save. Laptop search should prioritize mobile GPU/CPU variants where available.
- Hardware can be manually entered if FPSHQ has no match; label it as manual and explain that an FPS forecast needs a catalog match.
- Search for a game and request an FPS estimate; display resolution/preset, FPS and range/1% low where available, verdict, and whether data is a measured benchmark or model estimate. Link/credit FPSHQ.
- Optional list filtering can show games forecasting above a chosen FPS threshold, but keep the number of calls bounded. Don't fetch an FPS forecast for the entire catalog on every Home load.
- Specs are private to the account. Include connection/rate-limit/error/loading states, and let users edit/save again.
- Forecasts are estimates, not guarantees. Preserve the disclaimer about laptop power, heat, drivers, updates, and game scenes.

## Cross-platform visual and interaction requirements

### Responsive layout

- **Phone:** single-column, touch-first; bottom tabs; forms scroll and keep keyboard actions usable; cards/actions fit narrow width (including Realme Narzo 50 Pro-sized screens).
- **Tablet:** use available width without stretching form controls or text lines excessively; keep side filters only when they fit.
- **Desktop web:** max-width centered storefront content, top tabs, featured artwork, left filter sidebar, horizontal game shelves, keyboard-focusable controls, and normal page scrolling.
- Never hard-code a screen height for main content. Avoid clipped top headers/back buttons and horizontal overflow except intentional horizontal shelves/chips.

### Visual system

- Preserve the chosen light/dark mode and active accent theme on every route. Text must derive from theme tokens rather than assume white text or dark surfaces.
- Use consistent surface hierarchy, restrained shadows, rounded cards, clear labels, and ample touch targets. Shadows must not replace contrast or draw excessive GPU work on older phones.
- Reuse existing `useAppTheme`, theme color tokens, `createThemedStyles`, `GamePalLoader`, `GamingBackdrop`, `AppHeader`, and `ProfileAvatar` where appropriate. Avoid duplicating palette definitions inside screens.
- Keep motion short and purposeful. Support system reduced-motion. Preserve tab swipe semantics; don't add conflicting nested horizontal pan handlers over the tab pager.
- Every modal, dropdown, alert, and loading overlay must match the selected mode/palette, stay within viewport/safe-area bounds, and be dismissible where safe.
- Loading/empty/error/success states need designed layouts, not blank white/black screens, raw exception text, or spinner-only indefinite states.

## Existing behavior/data contracts to preserve

### Main service and storage paths

| Purpose | Existing source/contract |
|---|---|
| Auth | Firebase Authentication; email verification for email/password accounts; Google ID-token flow joins the same Firebase user model |
| Private account profile | `users/{uid}`; contains display name, username, DOB and private account fields |
| Game preferences | `users/{uid}/preferences/data`; categories and `sexualContentFilter` |
| Personal library/claimed offers | `users/{uid}/gameStatus/{gameId}`; status/title/thumbnail/platforms and optional giveaway type metadata |
| Public searchable profile | `publicProfiles/{uid}`; username, display name and optional avatar fields only |
| Private social links | `users/{uid}/socialLinks/links`; Discord/Signal fields; show only after an accepted friendship |
| Friendship graph | `friendships/{stablePairId}` with members, requesterId, recipientId, status (`pending` or `accepted`) |
| Friend reviews | `games/{gameId}/reviews/{reviewId}`; userId, userName, text, timestamp |
| Global catalog cache | `global_games/{gameId}` (where used by Home/search) |
| Private PC profile | `users/{uid}/pcProfile/specs` |
| Game catalog/details | RAWG API; API key is currently an Expo public env setting, so it is not a server secret |
| Free offers | GamerPower API |
| PC benchmarks/forecast | FPSHQ API (bounded queries, local cache, no documented key in current implementation) |
| Avatar files | authenticated Cloudflare Worker + R2; Firebase ID token; optional uploads only; no online GIF search |
| Theme | local persisted settings via theme provider; mode and accent palette |
| Notifications | local device notifications/settings; giveaway checks are foreground polling, not background push guarantees |

Firestore security is defined in `firestore.rules`. A UI redesign must not relax rules, add public DOB/PC specs/contact data, or bypass auth checks. Do not edit/deploy Firebase rules just to restyle a screen.

### State and user journey invariants

- Authentication gate and onboarding route decisions live in `app/_layout.tsx` and `lib/auth-routing.ts`.
- A valid game status is one of To Play, Playing, Completed, or Claimed (claimed types distinguish DLC/loot and other offers).
- Under-18 content filtering is applied on Home, Giveaways, Details, and friend-visible library/reviews. The UI control does not override the under-18 restriction.
- Friend library/contact access requires an accepted friendship; public search data is a deliberately limited profile.
- Games and giveaway records are real remote/cache-backed results. Preserve deduplication, pagination, sorting, filters, timeouts, and errors.
- Avatar uploading is optional and uses the existing authenticated Worker endpoint; don't directly upload to Firebase Storage or expose Worker credentials.
- Google OAuth IDs are configuration only. Never request or include `.env` values, OAuth client secrets, signing passwords, Firebase Admin credentials, or service account keys in a redesign prompt.

## Route-to-file index

| Route | File | Screen |
|---|---|---|
| `/login` | `app/login.tsx` | Login/email + Google |
| `/signup` | `app/signup.tsx` | Signup and password guidance |
| `/preferences` | `app/preferences.tsx` | Genre selection after auth/profile |
| `/(tabs)` | `app/(tabs)/index.tsx` | Home / Store |
| `/(tabs)/free_now` | `app/(tabs)/free_now.tsx` | Giveaways |
| `/(tabs)/friends` | `app/(tabs)/friends.tsx` | Friends/search/requests |
| `/(tabs)/profile` | `app/(tabs)/profile.tsx` | Profile/settings/library entry |
| `/details?id=…` | `app/details.tsx` | Game details/status/reviews |
| `/my-games` | `app/my-games.tsx` | Library filters and cards |
| `/edit-profile` | `app/edit-profile.tsx` | Account/social/avatar editing |
| `/friend-profile?uid=…` | `app/friend-profile.tsx` | Accepted friend details |
| `/appearance` | `app/appearance.tsx` | Mode and accent palette |
| `/pc-compatibility` | `app/pc-compatibility.tsx` | Hardware and FPS forecasts |

`app/text.tsx` is a development/debug route, not a product destination; do not include it in primary navigation.

## Suggested implementation strategy for a new UI

1. Create a design system first: semantic theme tokens for backgrounds/surfaces/text/borders/accent/status, spacing, radii, typography, and responsive breakpoints.
2. Build reusable primitives (screen shell, page header, buttons, inputs, cards, chips, empty/error/loading states, modal sheet, game card, offer card, avatar, status badge).
3. Restyle one route at a time while retaining existing route components, data hooks, callbacks, and Firestore/service functions. Keep a small diff per route.
4. Check every route in Light/Dark and at least Classic plus one console theme; Auto must track the device. Check cards and all overlays, not only the page background.
5. Review narrow phone, tablet, and wide desktop. Validate back, tabs, horizontal swipes/shelves, filter apply/clear, forms/keyboard, empty state, error retry, and sign-out.
6. Only after a route's controls still work, consolidate repeated markup into shared visual components. Avoid a large rewrite of the root navigator, Firebase helpers, API services, Firestore rules, or recommendation logic as part of a visual-only pass.

## Acceptance checklist before calling the redesign complete

- [ ] Login, Signup, email verification, Google sign-in, profile completion, preferences, and optional PC setup still reach the right destination.
- [ ] All four tabs work on Android and web; mobile tab swipes and desktop top tabs behave as intended.
- [ ] Home search opens the chosen result, filters combine/apply/clear, genre View All works, refresh is available, and empty/error/loading states are clear.
- [ ] Giveaway platform/type filters work; Claim stores the correct offer/DLC classification; Open/Share fit; notification selections persist.
- [ ] Friends search/add/accept/dismiss/view works; only accepted friends expose profile/library/contact data; request alerts remain controllable.
- [ ] My Games works for empty and populated libraries; all six filters and status/remove actions work; claims resolve safely.
- [ ] Details status, review, share, screenshots, requirements, filter block, and back actions remain functional.
- [ ] Profile edit saves DOB and social links, avatar can be changed/removed/skipped, and age filtering remains correct.
- [ ] PC hardware can be saved; game FPS search/estimate works or displays an actionable provider error; no uncontrolled catalog-wide request fanout.
- [ ] Light/Dark/Auto and every accent theme are legible on every page, dialog, dropdown, loading, and empty state.
- [ ] Web is responsive, has no clipped header/back control or unintended horizontal page overflow, and honors reduced motion.
- [ ] No private fields/secrets were copied into UI, docs, logs, or public profile data.

## Related project references

- [`README.md`](README.md): install, run, environment variable names, Google OAuth and avatar Worker setup.
- [`PROJECT_HANDOFF.md`](PROJECT_HANDOFF.md): implementation history, known issues, backend configuration and build notes.
- [`CHANGELOG.md`](CHANGELOG.md): accumulated feature changes on the current branch.
- `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, and `lib/theme.tsx`: auth routing, responsive navigation, and visual theme source of truth.
- `firestore.rules`: security contract; keep it aligned to data behavior, not visual layout.
