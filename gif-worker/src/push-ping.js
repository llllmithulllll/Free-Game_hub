import { sendAndroid } from "./fcm.js";

export async function pushPing(request, env, uid, path, json, origin, body) {
  const answer = (message,status) => json({message},status,origin);

  if (path === "/ping-device") {
    const token = body.token;
    if (typeof token !== "string" || !/^(?:fcm:[\w:-]{40,2048}|Expo(?:nent)?PushToken\[[\w-]{8,160}\])$/.test(token)) {
      return answer("Invalid device", 400);
    }
    if (body.remove === "yes") {
      await env.PING_DB.prepare("DELETE FROM devices WHERE token=? AND uid=?").bind(token, uid).run();
      return answer("Removed", 200);
    }
    if (token.startsWith("fcm:") && !env.FCM_SERVICE_ACCOUNT) return answer("Android push credentials are missing on the server.", 503);
    if (typeof body.previous === "string" && body.previous !== token) {
      await env.PING_DB.prepare("DELETE FROM devices WHERE token=? AND uid=?").bind(body.previous, uid).run();
    }
    await env.PING_DB.prepare("INSERT INTO devices(token,uid) VALUES(?,?) ON CONFLICT(token) DO UPDATE SET uid=excluded.uid").bind(body.token,uid).run();
    return answer("Registered",200);
  }
  const to = body.to;
  if (typeof to !== "string" || !/^[\w-]{1,128}$/.test(to)) return answer("Invalid recipient",400);
  const endpoint = "https://firestore.googleapis.com/v1/projects/" + env.FIREBASE_PROJECT_ID + "/databases/(default)/documents/users/" + to + "/pings/" + encodeURIComponent(uid);
  const record = await fetch(endpoint,{headers:{Authorization:request.headers.get("Authorization")}});
  if (!record.ok) return answer("Ping unavailable",403);
  const fields = (await record.json()).fields;
  const event = fields?.sentAt?.timestampValue;
  const isReply = !!fields?.replyTo?.stringValue;
  const messages = isReply
    ? ["I'm in!", "In 5 minutes", "Maybe later", "Busy now"]
    : ["Up for a game?", "Join my party?", "Voice chat?", "One more round?", "Hop in Discord", "Waiting for you, hurry up!"];
  const message = messages[Number(fields?.index?.integerValue)] || "You have a friend ping.";
  if (!event || Math.abs(Date.now()-Date.parse(event)) > 120000) return answer("Expired",409);
  const {results} = await env.PING_DB.prepare("SELECT token FROM devices WHERE uid=? LIMIT 10").bind(to).all();
  if (!results.length) return answer("Your friend needs to enable phone ping notifications on their device.",409);
  const claim = await env.PING_DB.prepare("INSERT INTO deliveries VALUES(?,?,?) ON CONFLICT(sender,recipient) DO UPDATE SET event=excluded.event WHERE deliveries.event < excluded.event").bind(uid,to,event).run();
  if (!claim.meta.changes) return answer("Already processed",200);
  const release = () => env.PING_DB.prepare("DELETE FROM deliveries WHERE sender=? AND recipient=? AND event=?").bind(uid,to,event).run();
  const metadata = { url: "/(tabs)/friends", sender: uid, recipient: to, pingStamp: String(Date.parse(event)) };
  const outcomes = await Promise.allSettled(results.map(async ({ token }) => {
    let status;
    if (token.startsWith("fcm:")) {
      status = await sendAndroid(env, token.slice(4), message, metadata, isReply);
    } else {
      // Keep older installs and iOS working during migration.
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify([{
          to: token, title: "GamePal", body: message, data: metadata,
          categoryId: isReply ? undefined : "gamepal-ping-replies",
          channelId: "default", priority: "high", sound: "default",
        }]),
      });
      const ticket = (await response.json()).data?.[0];
      status = ticket?.details?.error === "DeviceNotRegistered" ? "expired" : ticket?.status;
    }
    if (status === "expired") {
      await env.PING_DB.prepare("DELETE FROM devices WHERE token=? AND uid=?").bind(token, to).run();
    }
    return status;
  }));
  const accepted = outcomes.some(result => result.status === "fulfilled" && result.value === "ok");
  if (accepted) return answer("Processed", 200);
  await release();
  if (outcomes.some(result => result.value === "credentials")) return answer("Check the server's FCM permissions.", 502);
  return answer("Phone delivery failed. Your friend may need to enable alerts again.", 502);
}
