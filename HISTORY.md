# GamePal history

| Milestone | Completed |
| --- | --- |
| Android foundation | Google sign-in, startup routing, profile setup and optional avatars. |
| Game discovery | Migrated the catalog to IGDB, added game facts, library title matching, trending shelves and skippable mobile onboarding. |
| December 4, 2026 · Deals | India RSS fallback, store filters, discount-ranked Top picks, refresh alerts and IGDB cover lookup with a controller fallback. |
| December 4, 2026 · Friends | Preset ping wheel, quick replies, opt-in push delivery through Cloudflare D1 and Expo, and device-local Discord DM shortcuts. Added rules and a collection group index for friend reviews. |

## Still open

- Confirm reviews load after the Firestore index finishes building.
- Verify closed-app ping delivery and replies on two physical phones, then test a release APK.
- Check deal artwork on Android. Regional title search and closed-app deal alerts are not implemented.
- Resolve the IsThereAnyDeal API credential for full API access. India RSS browsing works in the meantime.

### December 11, 2026
- Added hold-and-drag ping wheel with highlighted slices and tap/accessibility alternative.
- Added phone ping registration, background notification reply actions, and clearer push delivery errors; deployed Worker changes.
- Clarified editable @handle, protected unsaved profile changes, and reduced large photo upload sizes.
- TypeScript and targeted mocked push checks passed. Real-phone background delivery needs verification and configured Expo FCM credentials. Other notification types remain app-active checks.
