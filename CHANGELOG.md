# Change Log

## 2026-12-04 · Mobile redesign and discovery

- Translated the supplied console-grade reference into native mobile layouts: search-first Home, compact platform shelves, featured artwork, floating navigation dock, rounded giveaway/deal/library cards, and updated friends/auth/onboarding styling. The desktop web layout is unchanged.
- Removed the Home GamePal logo and “Discover games” heading on mobile.
- Divided each home catalog batch into non-overlapping genre shelves. A game appears only once across shelves; **View all** still filters by the selected genre.
- Added IGDB visits-based trending data in the Worker and a seven-second rotating mobile featured hero. Refresh rotates the hero and fetches a different catalog page for the shelves.
- Reordered game details so the hero and screenshots come before library actions, description, and publisher metadata.
- Added top-of-screen skip actions for first-time setup. Skipping writes empty preferences with sexual-content filtering enabled, then opens the app. The user can add a username and birth date later; unknown age stays filtered.
- Added an optional India deals endpoint backed by IsThereAnyDeal and a Worker-held API key. Without the key, the mobile Deals screen clearly falls back to international USD offers.
- Verified TypeScript and Worker JavaScript syntax. Deployed and checked the trending endpoint; it returned 75 games. India deals require the owner's API key before live verification.

This document summarizes the project's accumulated changes through `codex/next-feature`. It excludes `.env` values. The Worker is deployed for IGDB catalog and trending; optional avatar uploads require R2, while India deals require an IsThereAnyDeal key.

## App, navigation, and web

- Improved responsive storefront layouts for mobile and desktop, including search/filter alignment, genre shelves, horizontal game cards, view-all filtering, and themed scrollbars.
- Added subtle screen/card/button animations, swipe navigation transitions, reduced-motion handling, and a small animated tilt for the active tab icon.
- Added responsive game details with a game-art backdrop and back navigation.
- Fixed web compatibility issues, including native-only notification APIs running on web and the invalid Expo Router HTML component import.

## Games, library, and giveaways

- Added local game discovery caching, personalized genre ordering, fresh-game rotation, and pull-to-refresh behavior.
- Added giveaway type/section handling for games, DLC/loot, and other offers; platform filters and local notifications; tightened narrow-card claim/share layouts.
- Split claimed offers from claimed DLC in My Games and improved title matching so weak/ambiguous IGDB matches do not open an unrelated game.

## Accounts, profiles, and friends

- Kept preference onboarding after registration/login, collected date of birth, and added age-aware sexual-content filtering.
- Added a dedicated Edit Profile page for account details, age, Discord, and Signal links.
- Added public username profiles, friend search/requests/acceptance, friend game/review views, and profile avatars on friend/search rows.
- Replaced Tenor GIF search with optional photo/GIF upload from device or browser. Users can change/remove their avatar; choosing a profile picture is no longer required to access the app or save profile details.
- Replaced Android's browser-based custom-URI Google OAuth flow with native Google Credential Manager and Firebase ID-token authentication; retained Firebase popup sign-in on web. Added the explicit sign-in fallback for first-time users after a “no saved credential” response. Added Expo config and dependency setup. A local `google-services.json` and a fresh native APK build are required before testing this fix.
- Fixed the Firestore preference rule so under-18 users can save the required sexual-content filter, while only adults can disable it. Preference save errors now identify permission denials, and startup account checks time out to avoid an endless loader when Firestore stalls.
- Fixed first-time Google profile creation to include the email and server creation timestamp required by the Firestore `users/{uid}` create rule. Existing profile updates do not alter the creation timestamp.
- Avatar uploads now fall back to the documented deployed Worker URL when its optional `.env` override is missing; the selected-file Blob is explicitly narrowed before size/type validation.

## PC compatibility

- Added optional desktop/laptop hardware setup and profile settings for CPU, GPU, RAM, resolution, and preset.
- Added FPSHQ hardware search and per-game estimates, including estimated/measured labels and local caching.

## Appearance and brand

- Added Light/Dark/Auto appearance control and Classic, Xbox, PlayStation, Nintendo, Neon, and RGB accent schemes.
- Updated theme-aware text, cards, alerts, shadows, sliders, backgrounds, and platform marks.
- Added animated loading marks, a colored GamePal logo in Home, and the colored controller-only app icon without a wordmark. Adaptive icon assets include safe-zone padding.

## Backend, privacy, and setup

- Updated `firestore.rules` for age/preferences, libraries and giveaway types, private PC specs, social access, and optional uploaded avatar URLs/keys.
- Replaced Tenor search with an authenticated Cloudflare Worker upload/delete API backed by R2. The Worker validates Firebase ID tokens, checks image signatures and a 5 MB limit, and stores public avatar objects. No Tenor key is required.
- Added setup documentation in `gif-worker/README.md`, `README.md`, and this handoff. `.env` is ignored and no secret values are checked in.

## Files/services to configure before exercising avatar uploads

- Create the `gamepal-avatars` Cloudflare R2 bucket, then redeploy the updated Worker using [`gif-worker/README.md`](gif-worker/README.md). The deployed Worker URL stays `https://gamepal-gif-search.thakurmithlesh988.workers.dev`.
- Set `EXPO_PUBLIC_AVATAR_API_URL` in the local root `.env` to that Worker URL, then restart Expo. Do not share `.env` contents.
- Publish the updated `firestore.rules` file.
- For a new checkout, run `npx expo prebuild --platform android` before Gradle so the source icon settings are copied to generated Android resources.

## Verification status

- No end-to-end app build or test suite was run for this accumulated branch. The Google Credential Manager migration is source-configured but still needs the owner's local `google-services.json`, Android prebuild, release build, and device sign-in verification.
- The deployed Worker runs the IGDB catalog without R2. Optional avatar upload requires an R2 bucket binding and `FIREBASE_PROJECT_ID`; India deals require `ITAD_API_KEY`. Firebase rules still need to be published if that has not been done in Firebase Console.
- The installed APK can retain the old launcher icon until rebuilt and reinstalled.
