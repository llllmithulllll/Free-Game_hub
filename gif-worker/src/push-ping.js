export async function pushPing(request, env, uid, path, json, origin) {
  const answer = (message,status) => json({message},status,origin);
  const body = await request.json().catch(() => ({}));
  if (path === "/ping-device") {
    if (!/^Expo(nent)?PushToken\[[a-zA-Z0-9_-]{8,160}\]$/.test(body.token)) return answer("Invalid device",400);
    await env.PING_DB.prepare("INSERT INTO devices(token,uid) VALUES(?,?) ON CONFLICT(token) DO UPDATE SET uid=excluded.uid").bind(body.token,uid).run();
    return answer("Registered",200);
  }
  const to = body.to;
  if (typeof to !== "string" || !/^[\w-]{1,128}$/.test(to)) return answer("Invalid recipient",400);
  const endpoint = "https://firestore.googleapis.com/v1/projects/" + env.FIREBASE_PROJECT_ID + "/databases/(default)/documents/users/" + to + "/pings/" + encodeURIComponent(uid);
  const record = await fetch(endpoint,{headers:{Authorization:request.headers.get("Authorization")}});
  if (!record.ok) return answer("Ping unavailable",403);
  const event = (await record.json()).fields?.sentAt?.timestampValue;
  if (!event || Math.abs(Date.now()-Date.parse(event)) > 120000) return answer("Expired",409);
  const claim = await env.PING_DB.prepare("INSERT INTO deliveries VALUES(?,?,?) ON CONFLICT(sender,recipient) DO UPDATE SET event=excluded.event WHERE deliveries.event < excluded.event").bind(uid,to,event).run();
  if (!claim.meta.changes) return answer("Already processed",200);
  const {results} = await env.PING_DB.prepare("SELECT token FROM devices WHERE uid=? LIMIT 10").bind(to).all();
  if (results.length) {
    const response = await fetch("https://exp.host/--/api/v2/push/send",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(results.map(({token})=>({to:token,title:"GamePal",body:"You have a friend ping. Open GamePal to respond.",data:{url:"/(tabs)/friends"},channelId:"default"})))});
    if (!response.ok) return answer("Push unavailable",502);
    const tickets=(await response.json()).data;
    if (!Array.isArray(tickets) || tickets.every(ticket=>ticket.status!=="ok")) return answer("Device delivery unavailable",502);
  }
  return answer("Processed",200);
}
