const fs = require("node:fs");
const raw = process.env.GOOGLE_SERVICES_JSON;
if (!raw) throw new Error("Set GOOGLE_SERVICES_JSON to the Firebase Android client configuration in repository Actions secrets.");
const config = JSON.parse(raw);
const app = JSON.parse(fs.readFileSync("app.json", "utf8"));
const client = config.client?.find(c => c.client_info?.android_client_info?.package_name === app.expo.android.package);
if (!client) throw new Error("Firebase Android client does not match the app package.");
const project = config.project_info;
const variables = {
  FIREBASE_API_KEY: client.api_key?.[0]?.current_key,
  FIREBASE_PROJECT_ID: project.project_id,
  FIREBASE_AUTH_DOMAIN: project.project_id + ".firebaseapp.com",
  FIREBASE_APP_ID: client.client_info.mobilesdk_app_id,
  FIREBASE_MESSAGING_SENDER_ID: project.project_number,
  FIREBASE_STORAGE_BUCKET: project.storage_bucket,
  GOOGLE_WEB_CLIENT_ID: client.oauth_client?.find(c => c.client_type === 3)?.client_id,
};
for (const [name, value] of Object.entries(variables)) {
  if (!value || /[\r\n]/.test(value)) throw new Error("Missing or invalid Android client configuration for " + name);
  fs.appendFileSync(process.env.GITHUB_ENV, "EXPO_PUBLIC_" + name + "=" + value + "\n");
}
fs.writeFileSync("google-services.json", raw, { mode: 0o600 });
app.expo.android.versionCode = Number(process.env.GITHUB_RUN_NUMBER) + 1;
fs.writeFileSync("app.json", JSON.stringify(app));
