# GamePal

GamePal is a cross-platform game discovery and social library app built with Expo, React Native, TypeScript, and Expo Router. It runs on Android and as a responsive website. The web storefront uses a desktop game-store layout inspired by large PC game stores.

For the project’s current status, implementation decisions, known issues, and handoff notes, read [PROJECT_HANDOFF.md](PROJECT_HANDOFF.md) before changing code.
For a short record of completed work and remaining checks, see [HISTORY.md](HISTORY.md).
For a categorized list of changes on this branch, see [CHANGELOG.md](CHANGELOG.md).
For a screen-by-screen navigation map and requirements for a safe visual redesign, see [UI_REDESIGN_SPEC.md](UI_REDESIGN_SPEC.md).

## Features

- Discover and search games from IGDB, with genre/platform filters, personalized ordering, and horizontal genre shelves on mobile and a filterable cover grid on web. Mobile gives each title one home shelf and rotates the featured hero through IGDB's daily visit rankings.
- Claimed-offer title lookup rejects weak or ambiguous IGDB matches rather than opening an unrelated game page.
- Optional PC setup after game preferences, with a Profile settings entry to manage CPU/GPU/RAM, estimate FPS, and filter game search matches by FPS threshold.
- Appearance is a settings submenu: switch Light/Dark/Auto, choose Classic, Xbox, PlayStation, Nintendo, Neon, or animated RGB colors, and see matching animated platform/game marks in the Home tab and app backgrounds.
- Browse free game, DLC/loot, and other offers from GamerPower; claim offers to the personal library, open the giveaway, and share it.
- Maintain a library of games marked Playing, To Play, Completed, or Claimed. Claimed DLC has its own library filter. Tapping a claimed offer searches IGDB by title and opens the catalog detail page.
- Create an account with date of birth, choose onboarding preferences after login, or skip optional Google first-time setup with the sexual-content filter safely enabled until a birth date is added.
- Sign in with email/password or Google. Email signup shows and enforces an 8-character minimum with at least one letter and one number. Google accounts can complete or skip profile and game-preference onboarding; skipped accounts can add birth date and username later.
- Search players by username, send/accept friend requests, view accepted friends’ profiles and libraries, and open external Discord/Signal contact links.
- Optionally upload a profile photo or animated GIF from the device/browser. Files are validated and uploaded through a Firebase-authenticated Cloudflare Worker to R2, then shown on profiles and friend/search lists. No external GIF search or Tenor API key is used.
- On the website, use the bell to opt in to desktop alerts on HTTPS or localhost. Leave a GamePal tab open. Friend requests and pings need a signed-in session. International discounts and selected giveaways are checked every 15 minutes, subject to browser background throttling. The first check establishes a baseline.
- Enable local notifications for friend requests and platform-filtered new giveaways. These checks currently run while the app is active.
- Browse on mobile and desktop layouts. The web storefront includes subtle entry/hover/press animations and honors `prefers-reduced-motion`.
- Mobile uses a floating tab dock, compact search-first Home, tactile cards, and a detail order of artwork, screenshots, library controls, description, and metadata. Web uses a top navigation bar and responsive grids for catalog games, deals and giveaways. Dark mode is the default until a visitor saves an appearance choice.
- Browse Indian PC offers by store or see eight distinct Top picks ranked by discount. The Worker uses IsThereAnyDeal’s India RSS feed when the API key is missing or rejected. Mobile title search and game-detail offers use CheapShark in USD. Deal alerts compare offers when the page refreshes.
- Deal cards use provider artwork or an exact IGDB title match. A themed controller icon appears while a cover loads or when none is available.
- Tap or hold Ping on an accepted friend’s card or profile to send a preset invitation. The recipient can reply or dismiss it. Device push is opt-in. Link a Discord DM once on the device to open that conversation directly.
- Use the colored controller-only GamePal icon, without a wordmark, as the app mark; the selected navigation icon tilts slightly when its page is active.

## Stack and data sources

| Area | Technology |
|---|---|
| App and web | Expo SDK 54, React Native 0.81, React Native Web |
| Routing | Expo Router 6 (file-based) |
| Language | TypeScript |
| Authentication and database | Firebase Auth, Cloud Firestore |
| User-uploaded avatars | Cloudflare Worker + R2 object storage |
| Local preference/cache storage | AsyncStorage |
| Game catalog and detail data | IGDB API |
| Regional PC deals | IsThereAnyDeal API or India RSS via Cloudflare Worker, with CheapShark for international offers |
| Free offers | GamerPower API |
| PC FPS compatibility data | FPSHQ API |
| Motion | React Native Reanimated and web CSS |

## Important routes and files

```text
app/
  _layout.tsx                 Root auth/onboarding gate, theme provider, route stack
  +html.tsx                   Web document template and scrollbar/motion CSS
  login.tsx, signup.tsx       Authentication screens
  preferences.tsx             Post-login preference onboarding
  pc-compatibility.tsx        Private hardware profile and FPS lookup
  details.tsx                 IGDB game detail page
  edit-profile.tsx            Profile editing and optional photo/GIF upload
  friend-profile.tsx           Accepted friend profile/library
  my-games.tsx                 Personal game library and status filters
  (tabs)/
    _layout.tsx               Home/Giveaways/Deals/Friends/Profile navigation
    index.tsx                  Home catalog, search, filters, storefront shelves
    free_now.tsx               GamerPower giveaways, claim/share and alerts
    deals.tsx                  PC deals with optional India regional feed
    friends.tsx                Public-profile search and friend relationships
    profile.tsx                User profile, settings, appearance control
lib/
  firebase.ts                  Firebase initialization
  theme.tsx                    Theme context and themed alerts/styles
  local-notifications.ts       Local notification helpers/settings
  game-catalog.ts              IGDB title lookup used for claimed offers
  pc-performance.ts            FPSHQ API calls and one-hour local cache
  profile-avatars.ts           Authenticated upload/delete calls to the avatar Worker
  social.ts                    Stable friendship document ID helper
firestore.rules                Firestore security and data validation rules
gif-worker/src/index.js        Avatar Worker; verifies Firebase ID tokens and uses R2
gif-worker/src/catalog.js      IGDB catalog and daily trending visits endpoint
gif-worker/src/india-deals.js  Optional India regional deals proxy
firebase.json                 Maps Firestore deployment to firestore.rules
```

The icon source is configured in `app.json`; adaptive foreground assets live in `assets/gamepal/`. When regenerating native Android files on another checkout, run `npx expo prebuild --platform android` before the Gradle build so the updated icon is copied into Android resources. The Android resources in this workspace are generated locally and are excluded from Git.

## Local setup

### Environment variables

Create a root `.env` file. Never paste its values into chats, handoff documents, or source control. The required variable names are:

```dotenv
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID=
EXPO_PUBLIC_CATALOG_API_URL=https://gamepal-gif-search.thakurmithlesh988.workers.dev
EXPO_PUBLIC_AVATAR_API_URL=https://gamepal-gif-search.thakurmithlesh988.workers.dev
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=
```

Use the Firebase web app configuration. `EXPO_PUBLIC_AVATAR_API_URL` is an optional override; if omitted, the app uses the deployed GamePal avatar Worker URL. Expo embeds `EXPO_PUBLIC_*` values into builds, so treat distributable APKs as containing those client configuration values. Do not put server credentials or private admin keys in this file.

### Google sign-in setup

Android uses Google's native Credential Manager through `react-native-nitro-google-signin`; it does not use the old browser redirect to the app's custom `app://` URI. Web sign-in continues to use Firebase's popup flow. Android's native flow needs a fresh native build after installing or changing the sign-in package.

1. In Firebase Console, open **Authentication → Sign-in method** and enable **Google**. In **Project settings → General → Your apps**, select or add the Android app with package `com.llllmithulllll.freegamehub`.
2. Add the SHA-1 fingerprints for the keys that sign the APKs you will test. For the local debug key, from the project root:

   ```powershell
   cd android
   .\gradlew.bat signingReport
   ```

   Register both debug and release SHA-1 values if you test both APK types. If you later publish through Google Play App Signing, also register the Play **app signing key** SHA-1. Never share or commit a keystore or its passwords.
3. In Google Cloud Console, use the same project as Firebase. Ensure it has an **Android OAuth client** matching the exact package and SHA-1. Download the updated Android `google-services.json` from Firebase Project settings and place it at the project root as `google-services.json`. It is ignored by Git in this project. This is Firebase's client configuration file; do not put a service-account key or client secret in the app.
4. Use the **Web application OAuth client ID** from that same project as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` in your local `.env`. The Android client ID is registered in Google Cloud, but it is **not** entered into the app or `.env`; Credential Manager identifies the Android app from its package and signing certificate. If you already have `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` in `.env`, it is obsolete for Android and can be removed. No OAuth client secret belongs in the app.
5. For an OAuth audience in **Testing**, add each Google account you will test with under **Google Auth Platform → Audience → Test users**. You do not need to publish the website or add a website domain just to test the Android app. Authorized domains are for web OAuth origins/redirects.
6. Generate the native Android project and build a new standalone APK (run from the project root):

   ```powershell
   npx expo prebuild --platform android
   cd android
   .\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a
   ```

   Install `android\app\build\outputs\apk\release\app-release.apk` on the phone. A Metro reload or reinstall of an older APK cannot add the native Credential Manager code. After the Web client ID changes, rebuild the APK so the new value is embedded.

The Android button authenticates with Firebase using the Google ID token. It tries Credential Manager's saved-account flow, then account creation, then the explicit Google sign-in UI if no saved credential is found. App-created Google accounts continue through the existing username, date-of-birth, and game-preference onboarding. The remaining `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` is only for the separate iOS sign-in setup; iOS has not been configured or verified here.

Google sign-in uses Firebase Auth on web and native Credential Manager on Android. Google accounts are asked for an in-app username and date of birth before game-preference setup when those fields do not already exist.

### Install dependencies and run

From the project root:

```powershell
npm install
npm run web
```

Expo prints the local URL (typically `http://localhost:8081`). To run the app through Metro for Android development, use `npx expo start` and connect an Android development build or Expo Go as appropriate.

## Website deployment

[GamePal](https://free-game-hub.thakurmithlesh988.workers.dev/) uses Cloudflare Workers Builds with the GitHub repository `llllmithulllll/Free-Game_hub`. Push or merge into `main` to publish the website. The Android APK workflow runs independently on the same push.

- In Cloudflare, open **Workers & Pages → free-game-hub → Settings → Builds → Production**. Use branch `main`, root `/`, include `*`, no separate build command and deploy command `npx wrangler deploy`. Root `wrangler.jsonc` runs the configuration check and `npm run build:web` before uploading `dist/`. Do not commit generated assets.
- Keep the seven `EXPO_PUBLIC_FIREBASE_*` variables and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` under **Build variables**. These are bundled into the website. Never add private credentials. Rebuild after changes.
- Check Cloudflare’s build log for the pushed SHA and verify the active deployment. Reload Discover, a details URL, Deals, Giveaways and Google login. If no build appears, check GitHub app access to this repository and the production branch. If a build fails, fix the first error and retry.
- For local testing with Node 22 and a configured `.env`, run `npm ci` then `npx wrangler deploy --dry-run`. For an intentional manual production deployment run `npx wrangler deploy` from the repository root while signed into Cloudflare.
- API releases are separate. Deploy only intentional backend changes with `npx wrangler deploy --config gif-worker/wrangler.toml --keep-vars`. For a custom domain, append its full HTTPS origin without a trailing slash to `ALLOWED_ORIGINS`, redeploy the API, and add the hostname to Firebase Authentication's authorized domains.

## Android APK

For a standalone release APK, from the project root (after Android native files have been generated):

```powershell
cd android
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The expected output is:

```text
android\app\build\outputs\apk\release\app-release.apk
```

Use Java 17 for this project’s Gradle build. The Android Studio bundled Java 25 produced a Kotlin/Gradle error (`IllegalArgumentException: 25.0.4`); Java 8 is too old. The user has Java 17 installed and has set it in their environment. The arm64-only override avoids building unused ABIs and targets most current Android phones. A build must end with `BUILD SUCCESSFUL`; an existing APK in the output folder may be stale if the build failed.

## Firebase setup and data model

Enable Firebase Authentication Email/Password and create a Cloud Firestore database. Firestore rules are maintained in `firestore.rules`; `firebase.json` points at that file. Publishing is a separate Firebase Console/deployment action and is not performed by editing the local file.

Collections used by the app:

| Path | Purpose |
|---|---|
| `users/{uid}` | Private user profile and date of birth |
| `users/{uid}/preferences/data` | Selected categories and sexual-content preference |
| `users/{uid}/gameStatus/{gameId}` | Personal game library; giveaway claims include `giveawayType` |
| `users/{uid}/socialLinks/links` | Private Discord/Signal contact information |
| `users/{uid}/pcProfile/specs` | Private PC hardware profile (CPU/GPU/RAM and forecast settings) |
| `publicProfiles/{uid}` | Searchable display name/username and optional uploaded avatar URL/key, without email or date of birth |
| `friendships/{pairId}` | Pending/accepted relationships |
| `global_games/{gameId}` | Legacy catalog cache |
| `games/{gameId}/reviews/{reviewId}` | Game reviews |

Existing accounts become discoverable after they open Friends in the updated app once, which creates/backfills their public profile. Friend search queries `publicProfiles`; it does not enumerate Firebase Auth users.

After changing `firestore.rules`, paste the entire file into **Firebase Console → Firestore Database → Rules** and click **Publish**, or deploy with Firebase CLI after configuring the project. A local rules edit does not update the live database.

Profile photos/GIFs are optional. Uploads use a Cloudflare Worker backed by R2 because Firebase Storage requires Blaze for new buckets. Follow [gif-worker/README.md](gif-worker/README.md) to activate R2, create the bucket, deploy the Worker, and set `EXPO_PUBLIC_AVATAR_API_URL`. R2 currently includes monthly free usage, but enabling it requires subscription/billing activation and usage above the free allowance is billed. No Tenor API key or GIF-search service is needed. The Worker verifies Firebase ID tokens for uploads and deletes, validates file types and size, and serves selected avatar files through the same Worker URL.

## Known limitations

- Firestore persistence is in-memory on native; true offline support would require a different native Firestore integration.
- Giveaway and friend-request notifications are local checks while the app is active. Background/closed-app alerts need a trusted scheduled backend and remote push delivery.
- Catalog requests go through the Cloudflare Worker. Configure its Twitch credentials using the steps below.
- FPS lookup can filter up to eight matches from a game search by 30/45/60 FPS; catalog-wide compatibility filtering and extra hardware parameters (such as laptop power limits/VRAM) remain future work. FPSHQ documents game/GPU/CPU forecasts, hardware search, measured-versus-predicted labels, and commercial use with attribution. Fair-use guidance is about 60 requests/minute per IP; the app caches local lookup results for one hour. See [FPSHQ API docs](https://fpshq.com/en/api-docs/).
- FPS projections are estimates, not promises: resolution, preset, drivers, thermals, RAM, laptop power limits, game patches, and individual scenes affect actual results. The app should clearly display estimate versus measured data and confidence/ranges where returned.
- A React Native phone app cannot inspect a user’s Windows PC hardware. Users enter their profile manually; a future desktop detector would need a separately reviewed, signed desktop companion and explicit consent.
- Firestore rules were extended for the private `pcProfile/specs` document. Publish the updated local `firestore.rules` in Firebase Console before testing saves. FPSHQ requires no API key or `.env` value.
- Friend search only sees public profiles that have been created. Older accounts need to launch the updated app and visit Friends once.
- `firestore.rules` must be published in the Firebase project. This workspace cannot publish remote Firebase configuration.

## IGDB catalog setup

Register a confidential application in the [Twitch developer console](https://dev.twitch.tv/console/apps). Use the client ID and generated client secret as Worker secrets. From PowerShell:

```powershell
cd E:\project\app\gif-worker
npx wrangler secret put IGDB_CLIENT_ID
npx wrangler secret put IGDB_CLIENT_SECRET
npx wrangler deploy
```

Paste each value into its Wrangler prompt. The Expo app uses the existing GamePal Worker URL by default. To use a different Worker, set EXPO_PUBLIC_CATALOG_API_URL to its origin and rebuild. Add your website origin to ALLOWED_ORIGINS for web builds. Verify the deployment by opening the Worker URL with /catalog?q=Portal. A successful response contains game records.

Home, search and details use IGDB. Eligible types include main games, expansions and DLC. Older library entries resolve by a unique normalized title or alias. Ambiguous matches stay in the library. IGDB supplies screenshots and ratings. Titles with linked Steam pages offer access to publisher-listed PC requirements. PC performance forecasts still use FPSHQ. See [IGDB documentation and commercial partnership terms](https://api-docs.igdb.com/).

### Phone ping notifications and profile changes

Open **Friends → Alerts** and save once. Friends includes requests and phone pings. Free giveaways start enabled and deals are opt-in. Hold a friend's ping button, drag to a highlighted message, and release; release in the centre to cancel. Tap the button for the full preset list. Edit your @handle in **Profile → Edit Profile → Username**.

Rebuild the native app after installing this update (`npx expo run:android` for development, or `.\gradlew.bat assembleRelease` from the `android` directory). Notification replies use a new native dependency, so Metro reload alone is insufficient. Android uses direct FCM. Store a Firebase service account JSON for gamehub-1322d as the FCM_SERVICE_ACCOUNT Worker secret, then allow notifications once on each phone. Older Expo tokens and iOS use the legacy delivery path. End-to-end delivery on real phones has not yet been verified. Giveaway/deal alerts are still app-active checks.

Profile editing now warns before leaving with unsaved changes. Large still photos are resized before upload; animated GIF/WebP files remain intact.

### Automatic Android releases

Every push to main builds a standalone APK on GitHub Actions. A successful build publishes the APK and commit summaries under Releases. You can also run **Android APK release** manually from Actions. The build number increases with each run. Feature branches do not publish releases.

Configure these repository secrets under **Settings → Secrets and variables → Actions** before building:

| Secret | Value |
| --- | --- |
| GOOGLE_SERVICES_JSON | Contents of the Android client google-services.json for this package, including a Web OAuth client. |
| ANDROID_KEYSTORE_BASE64 | Base64-encoded Android release keystore. |
| ANDROID_KEY_ALIAS | The alias of the signing key in that keystore. |
| ANDROID_KEYSTORE_PASSWORD | Keystore password. |
| ANDROID_KEY_PASSWORD | Signing key password. |

Use your existing release signing key for APK updates. For a first release, create and back up a key through Android Studio → Build → Generate Signed App Bundle or APK → APK → Create new. Register its SHA-1 fingerprint in Firebase for Google login and download the updated Android client configuration. Earlier debug-signed installations may need to be uninstalled before installing the first release signed with the new key.

To copy a keystore in the required format using PowerShell, substitute its real path:

~~~powershell
Set-Clipboard -Value ([Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\path\to\release.jks')))
~~~

Paste the value directly into the Actions secret. Only Android client configuration belongs in GOOGLE_SERVICES_JSON. Keep service-account keys, signing material and Worker API secrets outside Git. After configuring the secrets, rerun a failed workflow or dispatch a fresh build.
