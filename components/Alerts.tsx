import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Linking, Modal, Platform, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useAppTheme, useThemedAlert } from "@/lib/theme";
import { enablePingAlerts, unregisterPingDevice, watchPingToken } from "@/lib/pings";
import {
  DEFAULT_NOTIFICATION_SETTINGS as off, loadNotificationSettings, saveNotificationSettings,
  requestLocalNotificationPermission, type LocalNotificationSettings as Settings,
} from "@/lib/local-notifications";

import { permission, startBrowserAlerts } from "@/lib/browser-alerts";

const web = Platform.OS === "web";
const GIVEAWAY_ALERT_PLATFORMS = [
  { label: "PC", value: "pc" },
  { label: "Steam", value: "steam" },
  { label: "Epic Games Store", value: "epic-games-store" },
  { label: "PlayStation", value: "ps4" },
  { label: "Xbox", value: "xbox-one" },
  { label: "Nintendo Switch", value: "switch" },
  { label: "GOG", value: "gog" },
  { label: "Ubisoft Connect", value: "ubisoft" },
];
const GIVEAWAY_ALERT_TYPES = [
  { label: "Games", value: "game" },
  { label: "DLC & loot", value: "loot" },
  { label: "Beta access", value: "beta" },
  { label: "Other offers", value: "other" },
];


const Alerts = createContext({ settings: off, openAlerts: () => {} });
export const useAlerts = () => useContext(Alerts);

function defaults(saved: Settings) {
  return saved.configured ? saved : { ...saved, friendRequests: true, giveawayAlerts: true };
}

const rows = [
  ["friendRequests", "Friends", web ? "Friend requests and pings when signed in" : "Friend requests and phone pings", "people-outline"],
  ["giveawayAlerts", "Free giveaways", "Games, DLC and other free offers", "gift-outline"],
  ["deals", "Deals", web ? "International discounts and price changes" : "Discounts from Indian stores", "pricetag-outline"],
] as const;

export function AlertsProvider({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  const alert = useThemedAlert();
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uid, setUid] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [syncError, setSyncError] = useState("");

  const revision = useRef(0);
  const saving = useRef(false);
  useEffect(() => {
    if (web) {
      const refresh = async () => {
        if (saving.current) return;
        const id = ++revision.current;
        const settings = await loadNotificationSettings();
        if (id !== revision.current) return;
        setSaved(settings);
        setAllowed(permission() === "granted");
      };
      const sync = (event: StorageEvent) => {
        if (!event.key || event.key === "@gamehub_notification_settings_v1") void refresh();
      };
      void refresh();
      const unsubscribe = onAuthStateChanged(auth,user => setUid(user?.uid || ""));
      window.addEventListener("storage",sync);
      window.addEventListener("focus",refresh);
      return () => {
        revision.current++;
        unsubscribe();
        window.removeEventListener("storage",sync);
        window.removeEventListener("focus",refresh);
      };
    }
    const refresh = async () => {
      if (saving.current) return;
      const id = ++revision.current;
      const [settings, permission] = await Promise.all([loadNotificationSettings(), Notifications.getPermissionsAsync()]);
      if (id !== revision.current) return;
      const granted = permission.granted || permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
      setSaved(granted ? defaults(settings) : settings);
      setAllowed(granted);
      setAttempt(n => n + 1);
    };
    const check = () => { void refresh().catch(() => setSyncError("Couldn’t check notification permission.")); };
    check();
    const unsubscribe = onAuthStateChanged(auth, user => setUid(user?.uid || ""));
    const listener = AppState.addEventListener("change", state => { if (state === "active") check(); });
    return () => { revision.current++; listener.remove(); unsubscribe(); };
  }, []);

  const ready = saved !== null;
  const settings = allowed && saved ? saved : off;
  useEffect(() => {
    if (!uid || !ready || Platform.OS === "web") return;
    let active = true;
    const enabled = settings.friendRequests;
    const stop = enabled ? watchPingToken() : undefined;
    const sync = enabled ? enablePingAlerts() : unregisterPingDevice();
    void sync.then(() => { if (active) setSyncError(""); }).catch(() => {
      if (active) setSyncError("Phone pings couldn’t sync. We’ll retry when you return to GamePal.");
    });
    return () => { active = false; stop?.(); };
  }, [uid, settings.friendRequests, attempt, ready]);

  const serialized = JSON.stringify(settings);
  useEffect(() => {
    if (!web || !allowed) return;
    setSyncError("");
    return startBrowserAlerts(JSON.parse(serialized),uid,setSyncError);
  },[serialized,uid,allowed]);

  const openAlerts = () => setDraft(web ? saved ?? off : defaults(saved ?? off));
  const close = () => { if (!busy) setDraft(null); };
  const save = async () => {
    if (!draft || saving.current) return;
    saving.current = true;
    revision.current++;
    setBusy(true);
    try {
      const enabled = draft.friendRequests || draft.giveawayAlerts || draft.deals;
      const granted = !enabled ? allowed : web
        ? permission() === "granted" || (permission() === "default" && await Notification.requestPermission() === "granted")
        : await requestLocalNotificationPermission();
      if (enabled && !granted) {
        setDraft(null);
        setAllowed(false);
        if (web) {
          alert("Browser alerts are off", permission() === "unsupported" ? "Use a compatible browser on HTTPS or localhost." : "Allow notifications in site settings, then save alerts again.");
          return;
        }
        alert("Notifications are off", "Allow GamePal notifications in your phone settings.", [
          { text: "Cancel", style: "cancel" },
          { text: "Open settings", onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      if (draft.deals !== saved?.deals) await AsyncStorage.removeItem("deals.seen");
      const next = { ...draft, configured: true };
      await saveNotificationSettings(next);
      setSaved(next);
      setAllowed(granted);
      setAttempt(n => n + 1);
      setDraft(null);
    } catch {
      setDraft(null);
      alert("Couldn’t save alerts", "Please try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  function choices(field: "giveawayPlatforms" | "giveawayTypes", title: string, options: typeof GIVEAWAY_ALERT_TYPES) {
    if (!draft) return null;
    const current = draft[field];
    return <>
      <Text style={{ color: colors.text, fontWeight: "700", marginVertical: 10 }}>{title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[{ label: "All", value: "all" }, ...options].map(({ label, value }) => {
          const selected = current.includes(value);
          const toggle = () => {
            const rest = current.filter(v => v !== "all" && v !== value);
            if (!selected && value !== "all") rest.push(value);
            setDraft({ ...draft, [field]: value === "all" || !rest.length ? ["all"] : rest });
          };
          return <Pressable key={value} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}
            onPress={toggle} style={{ padding: 10, borderRadius: 16, backgroundColor: selected ? colors.accent : colors.surfaceRaised }}>
            <Text style={{ color: selected ? colors.onAccent : colors.text }}>{label}</Text>
          </Pressable>;
        })}
      </View>
    </>;
  }

  return <Alerts.Provider value={{ settings, openAlerts }}>
    {children}
    {draft && <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 16 }}>
        <View style={{ width: "100%", maxWidth: 460, maxHeight: "90%", alignSelf: "center", backgroundColor: colors.surface, padding: 18, borderRadius: 22 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>{web ? "Browser notifications" : "Alerts"}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close alerts" hitSlop={12} onPress={close}><Ionicons name="close" size={24} color={colors.text} /></Pressable>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingVertical: 10 }}>
            {rows.map(([key, title, detail, icon]) => <View key={key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}>
              <Ionicons name={icon} size={22} color={colors.accentText} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}>{title}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{detail}</Text>
              </View>
              <Switch accessibilityLabel={title} disabled={busy} value={draft[key]} trackColor={{ true: colors.accent, false: colors.border }}
                onValueChange={value => setDraft({ ...draft, [key]: value })} />
            </View>)}
            {!!syncError && <Text style={{ color: colors.danger }}>{syncError}</Text>}
            <Text style={{ color: colors.textSecondary, marginVertical: 8 }}>{web ? permission() === "unsupported" ? "Desktop alerts require a supported browser and HTTPS or localhost." : permission() === "denied" ? "Notifications are blocked. Allow them in browser site settings to enable alerts." : "Keep a GamePal tab open for alerts. Deals and giveaways are checked every 15 minutes." : "Only pings can arrive while GamePal is closed."}</Text>
            {draft.giveawayAlerts && choices("giveawayPlatforms", "Giveaway platforms", GIVEAWAY_ALERT_PLATFORMS)}
            {draft.giveawayAlerts && choices("giveawayTypes", "Offer types", GIVEAWAY_ALERT_TYPES)}
          </ScrollView>
          <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={{ padding: 14, marginTop: 10, backgroundColor: colors.accent, borderRadius: 14 }}>
            <Text style={{ textAlign: "center", color: colors.onAccent, fontWeight: "800" }}>{busy ? "Saving…" : "Save alerts"}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>}
  </Alerts.Provider>;
}
