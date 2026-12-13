import { collection, onSnapshot, query, where, type Query } from "firebase/firestore";
import { db } from "./firebase";
import { isWebGameDeal, getGameDeals } from "./game-deals";
import { requestJson } from "./http-json";
import { isSexualContentGame } from "./content-filter";
import type { LocalNotificationSettings } from "./local-notifications";

export function permission() {
  return typeof window !== "undefined" && window.isSecureContext && "Notification" in window
    ? Notification.permission : "unsupported";
}

export function startBrowserAlerts(settings: LocalNotificationSettings, uid: string, report: (message: string) => void) {
  let active = true;
  const cleanup: (() => void)[] = [];
  function notify(title: string, body: string, path: string, tag: string) {
    if (!active || permission() !== "granted") return;
    try {
      const item = new Notification(title, {body, tag:"gamepal-"+tag, icon:"/favicon.ico"});
      item.onclick = () => {
        item.close();
        window.focus();
        if (location.pathname !== path) location.assign(path);
      };
      item.onerror = () => report("Your browser could not display an alert. Check system notification settings.");
    } catch {
      report("This browser doesn’t support desktop alerts. Try another desktop browser.");
    }
  }

  function watch(source: Query, ping: boolean) {
    let initialized = false;
    cleanup.push(onSnapshot(source, {includeMetadataChanges:true}, snapshot => {
      if (snapshot.metadata.fromCache) return;
      if (initialized) {
        for (const change of snapshot.docChanges()) {
          if (change.type === "removed" || change.doc.metadata.hasPendingWrites) continue;
          const data = change.doc.data();
          if (ping && data.sentAt) notify("GamePal ping","A friend sent you a ping.", "/friends","ping-"+change.doc.id);
          else if (!ping && data.status === "pending" && data.recipientId === uid)
            notify("New friend request","Open Friends to respond.", "/friends","request-"+change.doc.id);
        }
      }
      initialized = true;
    }, () => report("Couldn’t sync friend alerts. Check your connection and sign in again.")));
  }
  if (uid && settings.friendRequests) {
    watch(query(collection(db,"friendships"),where("members","array-contains",uid)),false);
    watch(collection(db,"users",uid,"pings"),true);
  }

  // Start each feed quietly. Keep recent IDs so reordered results don't repeat.
  const seen = new Map<string,Set<string>>();
  function fresh(feed:string, keys:string[]) {
    const previous = seen.get(feed);
    seen.set(feed,new Set([...keys,...(previous || [])].slice(0,500)));
    return previous ? keys.find(key => !previous.has(key)) : undefined;
  }
  async function scanDeals() {
    const rows = (await getGameDeals()).filter(isWebGameDeal);
    const keys = rows.map(row => row.url+"|"+row.price);
    const key = fresh("global",keys);
    if (!key) return;
    const row = rows[keys.indexOf(key)];
    notify("New game deal",row.title+" · "+row.currency+" "+row.price+" at "+row.store,"/deals","deal");
  }
  async function scanOffers() {
    for (const platform of settings.giveawayPlatforms) {
      if (!active) return;
      const suffix = platform === "all" ? "" : "?platform="+encodeURIComponent(platform);
      const rows = await requestJson<{id:number;title:string;type:string}[]>("https://www.gamerpower.com/api/giveaways"+suffix,12000);
      if (!Array.isArray(rows)) continue;
      const offers = rows.filter(row => {
        const type = /game/i.test(row.type) ? "game" : /loot|dlc/i.test(row.type) ? "loot" : /beta/i.test(row.type) ? "beta" : "other";
        return !isSexualContentGame(row) && (settings.giveawayTypes.includes("all") || settings.giveawayTypes.includes(type));
      });
      const key = fresh("offers-"+platform,offers.map(row => String(row.id)));
      const offer = offers.find(row => String(row.id) === key);
      if (offer) notify("New giveaway",offer.title,"/free_now","offer-"+key);
    }
  }
  if (settings.deals || settings.giveawayAlerts) {
    const scan = () => {
      if (settings.deals) void scanDeals().catch(() => {});
      if (settings.giveawayAlerts) void scanOffers().catch(() => {});
    };
    scan();
    const timer = setInterval(scan,15*60*1000);
    cleanup.push(() => clearInterval(timer));
  }
  return () => {active = false; cleanup.forEach(stop => stop());};
}
