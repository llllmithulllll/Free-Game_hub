# GamePal — Project Handoff

**Last updated:** 2026-12-17
**Workspace:** `E:\project\app`  
**Production branch:** `main`
**Audience:** A future AI assistant or developer continuing this project

Read this document and `README.md` before editing. This file records the product context, recent implementation work, known failures, and what still needs verification. It intentionally excludes `.env` contents and all API/Firebase values.

## Resume here first — 2026-12-17

- Commit `1e7be47` fixed Google login. A manual production deploy reached Google's sign-in page from the live button. The owner then saved GitHub app access for this repository. Verify the newest push using the Cloudflare check and deployment history. If the repository disappears from the Cloudflare GitHub app installation again, pushes can silently stop triggering builds.
- The separate Android release failed at **Build signed release APK** on that commit. Check Actions signing secrets before attempting an APK release. That workflow does not deploy the website.
- [GamePal production](https://free-game-hub.thakurmithlesh988.workers.dev/) runs on Cloudflare Workers static assets. Follow [the deployment guide](README.md#website-deployment) before pushing. Check `git status -sb`, the latest commit and Cloudflare Builds for that SHA. A successful Git push alone does not prove deployment.
- Root `wrangler.jsonc` builds the Expo website. `gif-worker/wrangler.toml` deploys a different, shared mobile/web API. The public origin is already allowed there and the hostname is authorized in Firebase. Preserve other origins, domains, bindings and secrets.
- Web Google login uses `signInWithPopup`. Keep `browserPopupRedirectResolver` in `lib/firebase.web.ts` for browsers or Firebase raises `auth/argument-error`. Static export uses in-memory persistence. Verify account completion with the owner.
- Web defaults to dark mode. Preserve the responsive Deals/Giveaways grids, limited auto-loading followed by Load more games, and opt-in browser notifications while the tab stays open. Keep phone-specific features on native.
- Earlier branch names, deployment plans and pending items below are historical. Check current code and live settings before acting on them. Leave unrelated local files such as `showcase/` alone.

## 1. Product goal

GamePal is a React Native + Expo game discovery and social library app that must work on Android phones and as a responsive website. The web storefront is intended to feel like a PC game store: prominent game artwork, category shelves, filters, and desktop-friendly navigation. The long-term goal expressed by the owner is a production-scale product.

Core product areas:

- Discover and search games through IGDB via the Cloudflare Worker.
- Browse free game, DLC/loot, and other offers from GamerPower; track claimed offers.
- Maintain a personal library and open details for games.
- Register/login with age-aware onboarding and preferences.
- Find players, add friends, and view accepted friends’ games/reviews.
- Expose optional Discord and Signal details to accepted friends, with communication handled externally.
- Provide light/dark/automatic appearance and a responsive web layout.

## 2. Changes included in the current feature branch

- Responsive Expo app/site: desktop storefront layout, game search and filtering, featured/catalog shelves, themed scrollbar, page/card transitions, swipe navigation, and reduced-motion support.
- Account onboarding: date of birth, preference setup after login, age-aware sexual-content filtering, and profile editing.
- Game library: statuses, claimed offers separate from DLC, conservative claimed-offer IGDB title matching, and Home refresh/discovery ordering.
- Giveaways: offer categories, platform filters, claim/share actions, and local notification settings.
- Friends: username search, requests/acceptance, public friend profiles, game/review visibility, and Discord/Signal contact links.
- PC compatibility: manual desktop/laptop CPU, GPU, and RAM profile; FPSHQ search/forecasts; profile settings and onboarding entry.
- Appearance: light/dark/auto, Classic/Xbox/PlayStation/Nintendo/Neon/RGB palettes, themed cards/alerts, animated background marks, and active-tab icon tilt.
- Brand assets: animated loading marks, colored GamePal wordmark in the Home header, and a colored controller-only app icon without the wordmark. `app.json` references the correct assets; Android generated launcher files are local/ignored and should be regenerated with Expo prebuild on another checkout.
- Optional profile picture upload: users may choose a photo or animated GIF, change it later, remove it, or skip it entirely. A Firebase-authenticated Cloudflare Worker stores files in R2 and serves them to profiles/friends; Tenor is no longer used.
- Avatar upload uses the deployed Worker URL as a fallback when `EXPO_PUBLIC_AVATAR_API_URL` is unset. A different Worker endpoint can override it; no secret is required for this public URL. The Worker and R2 bucket still must be live for uploads to succeed.
- Firestore rules for private PC specs, library giveaway types, optional avatar URLs/keys, and social access are maintained in `firestore.rules`.

The current Worker is deployed for IGDB catalog and mobile trending games. Avatar uploads still require an R2 bucket and its binding, which the owner has avoided because of billing. The deployed India RSS fallback returned 30 INR offers when the API rejected the configured key. No complete Android release build or Firebase Console rules publish was completed by the assistant.

### December 4 handoff

- **Deals.** Start with `app/(tabs)/deals.tsx` and `gif-worker/src/rss-deals.js`. The API returned 403 (“Invalid or expired api key”) in a direct test. RSS provides INR offers without a key. Top picks use discounts and store priority rather than popularity data. `components/DealArtwork.tsx` caches exact IGDB cover matches and limits concurrent lookups to two.
- **Friends.** `components/FriendPing.tsx` renders the invitation wheel and incoming prompt. Firestore keeps the latest ping per sender under `users/{recipient}/pings/{sender}`. Keep preset array indices stable for existing records. The Worker verifies Firebase auth and the saved ping before sending through Expo. Device registrations and delivery deduplication use D1 (`gif-worker/pings.sql`). Discord DM shortcuts are saved per account and friend on the device.
- **Reviews.** Friend profiles query the reviews collection group by userId. Deploy both `firestore.rules` and `firestore.indexes.json`. The deployed ascending group index was still building at the last check. Reopen the profile after it is ready.
- **Next verification.** Test the ping and reply with two accepted accounts, then verify background notification delivery on Android with FCM configured. Check the deal cards on an emulator, including a missing cover. A release APK containing this checkpoint has not been verified. See [HISTORY.md](HISTORY.md) for the short timeline.

### Latest mobile redesign

- The user supplied `gamepal_console_grade_tactile_gaming.tsx` as a visual reference and limited this pass to mobile. Do not port its React DOM components directly into Expo Native or replace its sample catalog with mock data.
- Mobile Home is search-first with platform quick shelves, IGDB visits-based rotating trending hero, and horizontal genre shelves. Each game is assigned to exactly one shelf; **View all** returns all matches for that genre. Pull-to-refresh fetches a different catalog page. The GamePal logo and “Discover games” heading are hidden on mobile Home, while web is unchanged.
- Mobile tabs use a floating dock while retaining the existing theme-specific console icon and swipe navigation. Profile moves My Games to a prominent wide card; Giveaways, Deals, Friends, Login, Signup, Preferences, My Games, and game details have mobile styling updates.
- Game details show artwork and screenshots before library controls, description, and metadata/publisher information. The first-time profile screen has **Skip setup**: it writes safe empty preferences and opens the app. The saved preference document also prevents a skipped account from being forced through setup on another device. No date of birth means the sexual-content filter stays on. Friends may generate a fallback username when opened; users can set their own in Edit Profile. Preferences has **Skip for now** and PC setup already has **Later**.
- Google basic sign-in does not provide date of birth. Google's People API needs a separate birthday scope and consent, and can return partial dates, so the app continues to request DOB directly for age filtering.
- The Worker `/catalog?trending=1` endpoint uses IGDB's daily Visits popularity primitive and was deployed and observed returning 75 games on 2026-12-04. `/deals-india` uses IsThereAnyDeal `country=IN` after `ITAD_API_KEY` is set as a Worker secret; missing or rejected credentials use the India RSS feed. Mobile browse falls back to CheapShark USD if the regional request fails. Search and per-game detail deals still use international USD offers.

## 3. Current repository and secrets

This feature branch is based on the earlier checkpoint `checkpoint/before-visual-redesign` and includes the subsequent implementation work. Do not run `git reset` or discard changes without checking with the owner. `/android` is git-ignored native output; app configuration and icon source assets are tracked instead.

The local root `.env` exists. Do not open it, print it, copy values into documentation, or commit it. `.env.example` contains blank placeholders.

## 4. Implemented features and decisions

### Authentication and age/preferences

- Signup collects date of birth; preference onboarding is intended to occur after login, not flash during registration.
- Under-18 users get sexual-content titles filtered. Adults can control the filter in Profile.
- New accounts choose game categories/preferences.
- Root navigation/auth routing is in `app/_layout.tsx`.
- Google auth uses Firebase Auth. Android now uses Google's native Credential Manager through `react-native-nitro-google-signin`, sending its ID token into Firebase `signInWithCredential`; web still uses Firebase `signInWithPopup`. The Android implementation avoids the unsupported `app://` browser OAuth redirect.
- Android auth follows the Credential Manager cascade: saved credential (`signIn`), new/account selection (`createAccount`), and explicit sign-in UI (`presentExplicitSignIn`) if no saved credential is found. This fallback was added after the user reported that the Google dialog closed with “Google sign-in did not return an account.”
- Preferences saving now permits the safe `sexualContentFilter: true` value for all ages, while the rules still forbid under-18/unknown-age accounts from setting it to `false`. Publish the updated `firestore.rules` in Firebase Console; local edits do not affect the live project.
- Startup Firestore profile/preference reads now have a 12-second timeout. If the lookup stalls/fails, the auth gate releases the startup loader and routes a signed-in user to the app instead of trapping them behind the animation. Route screens may still show their own connection/rules errors.
- Native Google auth configuration lives in `app.json` and expects a local root `google-services.json` from the Firebase Android app. That file is gitignored. Android uses `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` as the token audience; the Android OAuth client ID is configured by package + SHA-1 in Google Cloud/Firebase and is not an app `.env` field.
- A native rebuild is required after the package/config changes: `npx expo prebuild --platform android`, then `cd android; .\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a`. The user must add `google-services.json` locally first. This current change has not been built or device-tested.

### Recommendation/discovery

- Home uses IGDB through the Worker, with local AsyncStorage cache and pagination/search. The Worker sorts browse pages by total rating count and serves a separate Visits-based trending feed.
- Preference categories and locally stored discovery impressions affect ordering; the user asked for repetition to decrease and favored genres to be shown more often as interest signals accumulate.
- Pull-to-refresh and fresh game rotation were requested and implemented in Home.
- The web Home storefront has a featured title, genre shelves with horizontal scrolling, view-all filtering, search, and a desktop filter sidebar. The user previously reported empty shelves/alignment issues; code has been revised, but must be checked in the running browser because this was not visually verified in this session.

### Giveaways and My Games (latest implementation)

- `app/(tabs)/free_now.tsx` loads GamerPower offers, has Games/DLC & Loot/Other offer sections, claim tracking, open/share actions, platform/type filters, and local alerts.
- Latest change: giveaway action buttons wrap on narrow layouts, the card content has `minWidth: 0`, and Share has a compact fixed size to stop it escaping the card on the owner’s Realme Narzo 50 Pro.
- A claimed giveaway now stores a `giveawayType` field (`game`, `loot`, `beta`, or `other`).
- `app/my-games.tsx` adds separate **Claimed Offers** (non-DLC claims) and **Claimed DLC** filters alongside **All**. Older claims without `giveawayType` use title-based detection as a fallback.
- Tapping a claimed offer queries IGDB via `lib/game-catalog.ts`, then navigates to `/details` with a verified IGDB game ID. Successful lookup IDs are cached while My Games remains mounted.
- IGDB lookup removes known platform suffixes (for example, `(PC)` or `(Steam)`) and requires a unique exact match against the title or aliases. My Games explains when no safe match is found and lets the user search Home.
- **Firestore dependency:** `validLibraryEntry()` in `firestore.rules` must allow `giveawayType`; until the updated rules are published, new claim writes may be rejected.

### PC compatibility and FPS

- After first-time preference setup, users see an optional PC details screen with a **Later** option. Users can also open **Profile → PC compatibility** at any time.
- `app/pc-compatibility.tsx` lets the user search and choose a GPU and CPU from FPSHQ, enter RAM, choose target resolution and preset, save the configuration, and search a game to estimate its FPS.
- `lib/pc-performance.ts` calls FPSHQ’s public API directly (no API key or `.env` setting), caches searches/estimates locally for one hour, applies timeouts, and handles rate limits/provider errors. FPSHQ says responses are also cached for an hour and fair-use is about 60 requests/minute/IP. Keep the one-at-a-time game lookup bounded; a catalog-wide FPS filter is not implemented.
- Results explicitly label measured benchmarks versus modeled estimates, show FPS range/1% low when returned, and link the provider page. Forecasts are not guaranteed because laptop power limits, thermals, drivers, patches, settings and game scenes vary.
- PC data is stored at `users/{uid}/pcProfile/specs`, readable only by its owner in the local rules. `firestore.rules` has a validation block for the fixed `specs` doc. The user must publish the updated full rules file in Firebase Console before saving will work; this has not been published remotely by the assistant.
- Feature follow-up for production: catalog-wide filtering is not implemented. Avoid bulk fetching forecasts on each Home load; build a bounded/cached batch or negotiate higher capacity/service terms before expanding. A web/mobile app cannot inspect a Windows PC; current hardware entry is manual.

### Friends

- `app/(tabs)/friends.tsx` searches the signed-in user’s `publicProfiles` collection by `usernameLower`; it does not enumerate Firebase Auth accounts.
- Legacy accounts are backfilled when each account opens Friends in the updated app. Therefore, an old account may not appear until that person launches the updated app and visits Friends once.
- The current UI now explains this when search returns no result. Friends/read/write rules are in `firestore.rules`.
- The owner has not yet confirmed trying this updated behavior with existing accounts.

### Appearance, details, web and animation

- `lib/theme.tsx` owns Light/Dark/System mode, themed alerts, color mapping, and card shadows. The bulb appearance control is in Profile, with icon states requested by the owner.
- `app/+html.tsx` is the web document template. It must use standard HTML elements and Expo Router’s exported `ScrollViewStyleReset`; the installed Expo Router package did not export the `Html` component previously used. The unsupported `Html` import caused “Element type is invalid” and has been removed.
- The template adds a themed scrollbar, subtle web page/card/button motion, and a global `prefers-reduced-motion` override.
- `lib/theme.tsx` supports persisted Classic/Xbox/PlayStation/Nintendo/Neon/RGB accent schemes alongside Light/Dark/Auto. RGB cycles accent hues; low-opacity Xbox/PlayStation logos float behind Home, Giveaways, Friends, Profile, and PC compatibility. The background animation checks reduced-motion preference.
- `app/(tabs)/index.tsx` applies web motion classes and existing Reanimated card entrances.
- `app/(tabs)/_layout.tsx` adapts tabs for narrow/mobile versus wide/desktop web.
- Game details use the game art as a blurred backdrop, preserve a back action, and size hero content responsively.
- `expo-notifications` last-response/listener APIs are native-only; `app/_layout.tsx` guards them on web to prevent the reported web runtime exception.

## 5. Routes and architecture

Expo Router’s main entry is `expo-router/entry` (see `package.json`). Important files:

| File | Responsibility |
|---|---|
| `app/_layout.tsx` | Theme/auth/onboarding gate and root stack |
| `app/(tabs)/_layout.tsx` | Home, Giveaways, Friends, Profile tabs |
| `app/(tabs)/index.tsx` | IGDB home/discovery/storefront |
| `app/(tabs)/free_now.tsx` | GamerPower giveaways |
| `app/(tabs)/friends.tsx` | Player search and relationships |
| `app/(tabs)/profile.tsx` | Profile/settings/appearance entry |
| `app/my-games.tsx` | Personal game library |
| `app/details.tsx` | IGDB details/reviews/screenshots |
| `app/edit-profile.tsx` | Profile editing |
| `app/friend-profile.tsx` | Friend profile and library |
| `app/preferences.tsx` | Game preference onboarding |
| `lib/firebase.ts` | Firebase config and native/web SDK initialization |
| `lib/theme.tsx` | Theme state and themed alert UI |
| `lib/local-notifications.ts` | Notification permissions/settings/delivery |
| `lib/game-catalog.ts` | IGDB catalog and claimed offer title lookup |
| `lib/social.ts` | Stable relationship document ID |
| `lib/profile-avatars.ts` | Authenticated local image/GIF upload and owned-file deletion through the Worker |
| `gif-worker/src/index.js` | Firebase ID-token validation, image signature/size checks, R2 upload/delete, and public avatar reads |
| `components/ProfileAvatar.tsx` | Optional uploaded avatar display, with a fallback icon |
| `firestore.rules` | Full rules source |
| `firebase.json` | Points Firestore deployment to `firestore.rules` |

Environment variable names are documented in `README.md`; actual values are private and must remain in `.env`.

## 6. Firestore rules issue — current state

The rules file is plain Firestore Rules source beginning with `rules_version = '2';`. It must be pasted as the **entire file**, without Markdown fences or surrounding explanation, if using the Console. The local source is `firestore.rules`.

Recent Console errors (historical):

1. An earlier line-96/EOF parser error was in `validPreferences()` around the optional `sexualContentFilter` expression.
2. A subsequent full paste had one extra closing parenthesis at line 98 and a cascading `Unexpected '}'` around line 256.
The current rules include `giveawayType` validation for library entries, CPU/GPU profile validation, social/friendship access, and optional avatar URL/key validation. New avatars use `avatarProvider: 'upload'`; the URL is hosted by the upload Worker and the random storage key is scoped to the owner. Users may omit the avatar fields entirely.

The line-96/EOF and line-98 errors were from previous pasted versions; the current local `firestore.rules` was rewritten with explicitly grouped avatar checks. The Firebase CLI is not installed here, so the rules have not been compiled with the Firebase Rules parser. The owner must publish the latest whole `firestore.rules` file in Firebase Console (or deploy with Firebase CLI) before testing saves. Do not replace these rules with open `allow read, write` rules.

## 7. Android build status and prior errors

The owner wants to install the current app APK on a real Android phone. The only safe success indicator is `BUILD SUCCESSFUL` with a newly written APK; an existing output APK can be stale.

After pulling the branch, regenerate native assets/config from `app.json` with `npx expo prebuild --platform android` (do not use `--clean` unless intentionally recreating native files). Then from `android` (owner says Java 17 has already been configured in environment variables):

```powershell
cd android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a
```

Expected output:

```text
E:\project\app\android\app\build\outputs\apk\release\app-release.apk
```

History:

- Java 8 originally failed because React/Expo Gradle plugins require Java 11+.
- Android Studio bundled JBR reported Java `25.0.4`, which this project’s Kotlin Gradle plugin could not parse (`IllegalArgumentException: 25.0.4`). Java 17 exists at `C:\Program Files\Java\jdk-17` and got Gradle configuration moving.
- A user-reported release build failed at `:app:configureCMakeRelWithDebInfo[armeabi-v7a] FAILED`; they had not included the detailed CMake error. The suggestion was to build only `arm64-v8a`. The owner then asked for the command without JAVA_HOME setup and was given the command above.
- An assistant-side release build with Java 17 made it through bundling the latest JS and long native builds but was interrupted by the user before success. Do not claim that it produced a fresh APK. The old `app-release.apk` may still be present.
- If the same ABI failure persists despite the override, ask for the full CMake error lines immediately preceding the `FAILED` task. `armeabi-v7a` should not be configured when the CLI property is correctly applied.

Debug APKs may require Metro; use a successful release APK to launch independently on the phone.

## 8. Known reported errors and fixes

- **Google sign-in page reported `Error 400` / “custom URI is not enabled for your Android client”:** Android had been using `expo-auth-session` browser OAuth with the app's `app://` scheme. Replaced the Android platform implementation with Credential Manager (`components/GoogleSignInButton.android.tsx`) and retained the existing Firebase web popup and iOS fallback. Added the Nitro sign-in package, Expo plugin, and `android.googleServicesFile` config. To finish local setup, download the Firebase Android app's `google-services.json` into the repo root (ignored by Git), verify Google provider is enabled, ensure Android OAuth package/SHA-1 match the key used for the test APK, add testing accounts under OAuth Audience when app status is Testing, then prebuild and assemble a fresh APK. Do not use an Android custom-URI redirect, add localhost, or put Android client ID into `.env`. See README's Google sign-in setup.
- **Preferences denied for under-18 users / app appears stuck at startup:** The save always set `sexualContentFilter: true`, while the old rule mistakenly required adults for `true`. Corrected rule semantics: `true` is allowed for everyone; only adults can set it to `false`. Also improved preference error messages and added a 12-second timeout/fallback for root Firestore auth checks. Publish the corrected `firestore.rules` in Firebase Console and install a newly built APK to use these code changes.
- **Google username/profile save rejected despite published rules:** New `users/{uid}` documents require `email` and `createdAt`, but `edit-profile.tsx` previously omitted both when completing a first-time Google profile. The editor now writes the Firebase account email and server creation timestamp only when creating the profile doc, while retaining the existing update path. Rebuild/reload app JS after this source change; rules do not need another change for this issue.
- **Avatar upload said service URL was not configured:** `lib/profile-avatars.ts` now defaults to the deployed `gamepal-gif-search` Worker endpoint. Deploy the Worker/R2 before uploading; set `EXPO_PUBLIC_AVATAR_API_URL` only to override the endpoint. The file reader also narrows to a non-null Blob before validating size/type.

- **Web white screen / Expo Notifications API unavailable:** notification response APIs are guarded by `Platform.OS !== 'web'` in root layout.
- **Web “Element type is invalid” from undefined `Html`:** `app/+html.tsx` now uses intrinsic `<html>/<head>/<body>` and exported `ScrollViewStyleReset`.
- **Game catalog slow / giveaways spinner:** prior work added caching, request handling, and errors, but performance should still be verified on the actual phone/network.
- **Claimed offer opens an unrelated game:** `lib/game-catalog.ts` rejects ambiguous IGDB matches instead of defaulting to a first result. The My Games screen shows a safe no-match message. Verify against claims with editions, abbreviations, DLC titles, and similarly named sequels.
- **IGDB query has a platform suffix:** claimed-offer lookup strips common trailing platform labels such as `(PC)`, `(Steam)`, PS5, Xbox and Nintendo Switch before the IGDB request and exact-title check.
- **PC FPS data:** FPSHQ lookup is live in the optional PC compatibility route. Verify GPU/CPU autocomplete and a measured and a predicted game forecast on web and Android; verify Firestore save only after rules are published. No FPSHQ API key is needed. Catalog-wide filtering remains outstanding.
- **GIF profile search previously showed `FirebaseError: not-found`:** Tenor stopped accepting new API clients in January 2026, so search was removed. The app now permits optional local photo/GIF uploads through `EXPO_PUBLIC_AVATAR_API_URL`. The owner deployed the old Worker at `https://gamepal-gif-search.thakurmithlesh988.workers.dev`; it must be redeployed from this branch after creating the `gamepal-avatars` R2 bucket and setting only `FIREBASE_PROJECT_ID`. No `TENOR_API_KEY` is needed. R2 has a monthly free allowance, but activating its subscription and usage above the allowance can incur charges; see `gif-worker/README.md` before activation.
- **Profile picture requirement:** The route gate no longer forces avatar selection. Profile pictures are optional; Edit Profile offers change/remove and allows saving without an avatar. The Worker limits uploads to 5 MB and JPEG/PNG/WebP/GIF signatures. Publish updated `firestore.rules`, set `EXPO_PUBLIC_AVATAR_API_URL`, and test uploads with an authenticated account.
- **App icon still showed GAME HUB:** Expo config and adaptive icon assets now use the colored controller mark without wordmark. Android launcher resource changes in this workspace are under the ignored `/android` output; run the prebuild command above before building a new APK on another checkout.
- **Game shelves were empty / scrollbar looked native:** Home category grouping and layout were revised; no recent browser QA was performed.
- **Profile edit unmatched route / app startup issues:** profile editor route and root route gating have been updated historically; test after generating a current APK.
- **Firestore rules line 98:** corrected locally as documented above; remote publish remains unconfirmed.

## 9. Next work recommended

1. Ask the owner to confirm whether the corrected entire `firestore.rules` file publishes. If not, get the exact current Console message and line; do not guess.
2. Have the owner build using Java 17 and the arm64-only Gradle command. If it fails, collect the full CMake diagnostic before changing ABIs or native configuration.
3. Verify claimed offer layout on Realme Narzo 50 Pro: Claim/Open/Share stay inside narrow cards, and actions remain usable.
4. Verify a `type: loot` claim lands in **Claimed DLC**, a game claim lands in **Claimed Offers**, and tapping a claimed game resolves through IGDB to the correct detail page.
5. Test legacy friend search only after each old account opens Friends once. Verify rules are published and report permission-denied errors accurately.
6. Run the web app via `npm run web`; check desktop, tablet, mobile, tabs, search/sidebar alignment, category shelves, detail navigation, reduced-motion behavior, and giveaway layout.
7. Do not add or run automated tests unless the owner asks; keep a clear record of what was actually verified.

## 10. PC compatibility / FPS feature research and implementation

The owner wants users to save PC specs, filter to games that should run, and see expected FPS. Research on 2026-11-19 identified the FPSHQ API as the strongest practical candidate found for a prototype/initial integration:

- Official docs: `https://fpshq.com/en/api-docs/`.
- Documents `/search` for game/GPU/CPU slugs, `/fps` for game + GPU + optional CPU + resolution + preset, and paginated `/games`, `/gpus`, `/cpus` catalogs. It returns FPS, verdict, benchmark-versus-prediction source, and may return uncertainty ranges.
- Vendor describes its catalog as ~60k games, ~1.9k GPUs, ~415 CPUs and ~58k FPS measurement rows. Its terms state commercial use is allowed with visible attribution. Fair-use guidance is approximately 60 requests/minute/IP and responses are cached for one hour; confirm sustained production volume/terms directly with the provider before launch.
- Do not label a modeled projection as measured FPS. Surface the source, resolution/preset, and range/confidence. Real results vary with laptop power limits, thermals, drivers, RAM, patches, upscaling, and in-game scenes.
- A mobile app cannot automatically detect a Windows desktop’s CPU/GPU/RAM. The safe first design is user-entered specs saved to their own Firestore profile. A future auto-detection companion must be a separate signed desktop app, transparent, opt-in, and minimized to hardware identifiers.
- Avoid requesting one forecast for every IGDB game on every app open. Use user search / current visible results, a bounded recommendation set, memoized per-spec forecasts, local/server cache with expiry, request deduplication, and graceful behavior on provider limits. For robust commercial scale, abstract the FPS provider behind `lib/` or a backend and confirm service terms/SLA and volume with FPSHQ. The separate backend also protects future private credentials, though this API currently documents no key requirement.
- Other researched options: PCGameBenchmarks-associated GitHub snapshots list requirements and modeled FPS for 17k+ games under CC BY 4.0 and report estimates can be off about 30% typically / 40% for integrated GPUs; useful for offline comparison but not a live guaranteed API. PCGamingWiki offers useful game metadata but rate-limits and is not an FPS-prediction service. System Requirements Lab documents a site-integrator path; request a partnership/API quote before relying on it for a commercial integration.
- Implemented initial cross-platform slice: optional **PC compatibility** onboarding/settings route, manual CPU/GPU/RAM + resolution/preset, FPSHQ search/autocomplete, saved private Firestore specs, and per-game forecast with visible “estimate” / “measured” labels and attribution. Catalog-wide filtering remains next; integrate via bounded current Home results and cached lookups rather than a forecast for every title.

## 11. API sourcing and current recommendation

The current catalog is IGDB via a Worker. For production, continue to validate match quality, image rights, attribution, quotas, and commercial terms. Keep private API credentials in Worker secrets, never `EXPO_PUBLIC_*`. The FPSHQ API should be evaluated on representative laptop/integrated GPUs and real user configurations before presenting its projections as dependable.

## 12. Appearance palettes and animated background marks

- User-requested palettes are Classic (existing gold), Xbox green, PlayStation blue, Nintendo red, Neon purple, and RGB. Palette selection is in a dedicated **Appearance** card on Profile, with the bulb cycling Light/Dark/Auto.
- RGB cycles only the accent color, not screen backgrounds. Xbox/PlayStation brand marks appear at low opacity and float slowly behind primary app screens. `useReducedMotion()` disables their movement.
- The brand marks use FontAwesome5’s local icon fonts, so no remote images/network requests are introduced. Verify visible layering on Android and the web; adjust if they sit over opaque content.

## 13. Session collaboration notes

- The owner prefers concise, direct help and often wants commands/files to copy and run themselves.
- The owner previously asked to conserve tokens and run Android builds locally; provide exact commands when requested and distinguish debug vs release APKs.
- Do not ask for `.env` values. Work with variable names and report missing config without revealing values.
- Do not claim remote Firestore rules have been published; editing `firestore.rules` only changes this workspace.
- Preserve all existing uncommitted changes and the named checkpoint branch.

## 2026-12-11 — Ping wheel, phone notifications, and profile editing

- Hold a friend's ping icon, drag over a highlighted wheel slice, and release to send. Release in the centre or outside the wheel to cancel. Tap offers all existing preset messages, including accessible activation.
- Friends includes Enable phone ping notifications. The authenticated Worker sends Expo push notifications immediately after a ping is saved; this does not depend on the recipient opening the app. Notification actions support preset replies through expo-task-manager, with account and ping timestamp validation.
- Worker errors now distinguish unregistered recipient devices and invalid push credentials. Failed deliveries release their deduplication claim for retry. An accepted Expo ticket is not proof of device delivery.
- Edit Profile exposes Username / @handle, accepts a pasted leading @, and continues to update the public searchable profile. Existing username validation applies; uniqueness is not enforced by this change.
- Profile editing tracks unsaved changes and prompts Save, Discard, or Keep editing on navigation. Large JPEG/PNG avatars are resized before upload; GIF/WebP animations are preserved. Upload progress is visible.
- Native rebuild required for expo-task-manager and expo-image-manipulator. Reloading Metro is insufficient.
- Verified: TypeScript, diff whitespace, mocked Worker device/credential/network/success cases, and wheel cardinal mapping. Worker deployed successfully. Real-device gesture feel, notification replies, and background delivery remain unverified. Android Expo FCM credentials and device permission are required; force-stopped apps and OS restrictions can prevent delivery.
- Scope: giveaway/deal/friend-request alerts still use their existing app-active checks; they have not been migrated to server push. No Firestore rules changed in this update.
