const encoder = new TextEncoder();
const oauth = "https://oauth2.googleapis.com/token";
let cached;
let pending;

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function authorize(env) {
  const account = JSON.parse(env.FCM_SERVICE_ACCOUNT);
  if (account.project_id !== env.FIREBASE_PROJECT_ID || account.type !== "service_account") {
    throw new Error("Wrong FCM project");
  }
  const pem = account.private_key.replace(/-----[^-]+-----|\s/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), c => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: account.client_email, aud: oauth, iat: now, exp: now + 3600,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
  };
  const unsigned = [{ alg: "RS256", typ: "JWT" }, claims]
    .map(value => base64url(encoder.encode(JSON.stringify(value)))).join(".");
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(unsigned));
  const response = await fetch(oauth, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: unsigned + "." + base64url(new Uint8Array(signature)),
    }),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("FCM authorization failed");
  cached = { token: result.access_token, expires: Date.now() + (result.expires_in - 120) * 1000 };
  return cached.token;
}

export async function sendAndroid(env, token, message, metadata, isReply) {
  let access = cached?.expires > Date.now() && cached.token;
  if (!access) {
    pending ??= authorize(env).finally(() => { pending = undefined; });
    access = await pending;
  }
  // Android's Expo notification builder reads actions from the data payload.
  const data = {
    title: "GamePal", message, body: JSON.stringify(metadata), channelId: "default",
    ...(!isReply && { categoryId: "gamepal-ping-replies" }),
  };
  const response = await fetch("https://fcm.googleapis.com/v1/projects/" + env.FIREBASE_PROJECT_ID + "/messages:send", {
    method: "POST",
    headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { token, data, android: { priority: "high", ttl: "300s" } } }),
  });
  if (response.ok) return "ok";
  if (response.status === 401) cached = undefined;
  const error = (await response.json()).error;
  if (error?.details?.some(detail => detail.errorCode === "UNREGISTERED")) return "expired";
  return [401, 403].includes(response.status) ? "credentials" : "failed";
}
