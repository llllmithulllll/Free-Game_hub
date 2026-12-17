// Fail before publishing a site whose login page cannot initialize Firebase.
if (require("node:fs").existsSync(".env")) process.loadEnvFile();
const required = [
  "FIREBASE_API_KEY",
  "FIREBASE_APP_ID",
  "FIREBASE_AUTH_DOMAIN",
  "FIREBASE_PROJECT_ID",
  "GOOGLE_WEB_CLIENT_ID",
];
const missing = required.map(key => "EXPO_PUBLIC_" + key).filter(key => !process.env[key]?.trim());
if (missing.length) throw new Error("Missing web build settings: " + missing.join(", "));
