import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import GamePalLoader from "@/components/GamePalLoader";
import GamingBackdrop from "@/components/GamingBackdrop";
import { Image } from "expo-image";
import { createThemedStyles, themeColors, useAppTheme, useThemedAlert } from "@/lib/theme";
import { useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform as NativePlatform } from "react-native";
import { useAlerts } from "@/components/Alerts";
import { showLocalNotification } from "@/lib/local-notifications";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  SectionList,  Text,
  TextInput,
  View,
  Platform,
} from "react-native";

import { auth, db } from "@/lib/firebase";
import { requestJson } from "@/lib/http-json";
import { isSexualContentGame, shouldFilterSexualContent } from "@/lib/content-filter";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";

const GIVEAWAYS_CACHE_KEY = "@gamehub_giveaways_cache_v1";
/* ---------------- DROPDOWN ---------------- */
function Dropdown({ label, value, options, onChange }: any) {
  const [open, setOpen] = useState(false);
  const selectedLabel = options.find((o: any) => o.value === value)?.label || "All";

  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={styles.filterLabel}>{label}</Text>
      <Pressable style={styles.dropdown} onPress={() => setOpen(true)}>
        <Text style={styles.dropdownText}>{selectedLabel}</Text>
      </Pressable>
      <Modal transparent visible={open} animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setOpen(false)}>
          <View style={styles.modalBox}>
            {options.map((opt: any) => (
              <Pressable
                key={opt.value}
                style={styles.option}
                onPress={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <Text style={styles.optionText}>{opt.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

async function fetchAlertGiveaways(selectedPlatform: string) {
  const url = selectedPlatform === "all"
    ? "https://www.gamerpower.com/api/giveaways"
    : `https://www.gamerpower.com/api/giveaways?platform=${encodeURIComponent(selectedPlatform)}`;
  const data = await requestJson<any>(url, 12000);
  return Array.isArray(data) ? data : Array.isArray(data?.giveaways) ? data.giveaways : [];
}

function getGiveawayAlertType(item: any) {
  const value = String(item.type || "").toLowerCase();
  if (value.includes("game")) return "game";
  if (value.includes("loot") || value.includes("dlc")) return "loot";
  if (value.includes("beta")) return "beta";
  return "other";
}

/* ---------------- MAIN SCREEN ---------------- */
export default function FreeNow() {
  const { colors } = useAppTheme();
  const showAlert = useThemedAlert();
  const router = useRouter();
  const isWeb = Platform.OS === "web";
  const [account, setAccount] = useState(auth.currentUser);
  useEffect(() => auth.onAuthStateChanged(setAccount), []);
  const [giveaways, setGiveaways] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [claimedIds, setClaimedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("all");
  const [type, setType] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterSexualContent, setFilterSexualContent] = useState(true);
  const { settings: notificationSettings, openAlerts } = useAlerts();
  const giveawayRequestId = useRef(0);



  useEffect(() => {
    let active = true;
    setFilterSexualContent(true);
    const loadContentPreference = async () => {
      const user = account;
      if (!user) return;
      try {
        const [profileSnap, preferencesSnap] = await Promise.all([
          getDoc(doc(db, "users", user.uid)),
          getDoc(doc(db, "users", user.uid, "preferences", "data")),
        ]);
        if (!active) return;
        setFilterSexualContent(shouldFilterSexualContent(
          profileSnap.exists() ? profileSnap.data().dateOfBirth : null,
          preferencesSnap.exists() ? preferencesSnap.data().sexualContentFilter : undefined,
        ));
      } catch (error) {
        console.error("Content preference load error:", error);
      }
    };
    void loadContentPreference();
    return () => {active = false;};
  }, [account]);

  useEffect(() => {
    let cancelled = false;
    const requestId = ++giveawayRequestId.current;
    const cacheKey = `${GIVEAWAYS_CACHE_KEY}_${platform}_${type}`;
    setLoading(true);
    setGiveaways([]);
    setErrorMsg(null);
    let fetched = false;
    AsyncStorage.getItem(cacheKey).then((cached) => {
      if (!cancelled && !fetched && requestId === giveawayRequestId.current && cached) setGiveaways(JSON.parse(cached));
    }).catch((error) => console.warn("Could not load cached giveaways:", error));
    fetchGiveaways(requestId).finally(() => {
      fetched = true;
      if (!cancelled && requestId === giveawayRequestId.current) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [platform, type]);

  useEffect(() => {
    if (!notificationSettings.giveawayAlerts || NativePlatform.OS === "web") return;
    let stopped = false;
    let scanning = false;
    const scan = async () => {
      if (stopped || scanning || AppState.currentState !== "active") return;
      scanning = true;
      const selectedPlatforms = notificationSettings.giveawayPlatforms.length ? notificationSettings.giveawayPlatforms : ["all"];
      const allItems: any[] = [];
      try {
        for (const selectedPlatform of selectedPlatforms) {
          const list = await fetchAlertGiveaways(selectedPlatform);
          if (stopped) return;
          const key = `@gamehub_seen_giveaways_${selectedPlatform}`;
          const previousValue = await AsyncStorage.getItem(key);
          const previousIds = previousValue ? new Set<string>(JSON.parse(previousValue)) : null;
          const currentIds = list.map((item: any) => String(item.id));
          if (previousIds) allItems.push(...list.filter((item: any) => !previousIds.has(String(item.id))));
          await AsyncStorage.setItem(key, JSON.stringify(currentIds));
        }
        const selectedTypes = notificationSettings.giveawayTypes.length ? notificationSettings.giveawayTypes : ["all"];
        const uniqueFresh = Array.from(new Map(allItems.map((item) => [String(item.id), item])).values())
          .filter((item: any) => selectedTypes.includes("all") || selectedTypes.includes(getGiveawayAlertType(item)));
        for (const item of uniqueFresh.slice(0, 3)) {
          await showLocalNotification(
            "New game giveaway",
            `${item.title} is free on ${item.platforms || "a supported platform"}.`,
            { url: "/free_now", giveawayId: String(item.id) },
          );
        }
      } catch (error) {
        console.error("Giveaway alert check failed:", error);
      } finally {
        scanning = false;
      }
    };
    // The first result establishes a baseline; only later discoveries notify.
    void scan();
    const timer = setInterval(scan, 15 * 60 * 1000);
    const appStateListener = AppState.addEventListener("change", (state) => {
      if (state === "active") void scan();
    });
    return () => {
      stopped = true;
      clearInterval(timer);
      appStateListener.remove();
    };
  }, [notificationSettings.giveawayAlerts, notificationSettings.giveawayPlatforms.join(","), notificationSettings.giveawayTypes.join(",")]);

  // Sync with the same collection used in Profile.tsx
  useEffect(() => {
    const user = account;
    setClaimedIds(new Set());
    if (!user) return;

    const ref = collection(db, "users", user.uid, "gameStatus");
    const unsubscribe = onSnapshot(ref, (snap) => {
      const ids = new Set<string>();
      snap.forEach((doc) => {
        if (doc.data().status === "Claimed") {
          ids.add(doc.id);
        }
      });
      setClaimedIds(ids);
    });

    return () => unsubscribe();
  }, [account]);

  async function fetchGiveaways(requestId = ++giveawayRequestId.current) {
    try {
      setErrorMsg(null);

      // Use the canonical www. host — GamerPower's own docs always show
      // https://www.gamerpower.com/api/..., and the bare domain can behave
      // differently for TLS/redirects on a real device's native network
      // stack than it does in dev tooling.
      let url = "https://www.gamerpower.com/api/giveaways";
      const params: string[] = [];
      if (platform !== "all") params.push(`platform=${platform}`);
      if (type !== "all") params.push(`type=${type}`);
      if (params.length) url += "?" + params.join("&");

      const data = await requestJson<any>(url, 12000);

      // Defensive: handle either a bare array (the documented real shape)
      // or a { giveaways: [...] } wrapper, in case that ever changes.
      const raw = Array.isArray(data) ? data : Array.isArray(data?.giveaways) ? data.giveaways : null;
      const list = isWeb && raw ? raw.filter((item:any) => /^https:\/\//i.test(item.open_giveaway_url)) : raw;

      if (!list && Number(data?.status) === 0) {
        if (requestId === giveawayRequestId.current) setGiveaways([]);
        return;
      }
      if (!list) {
        throw new Error("Unexpected response shape from GamerPower API");
      }

      if (requestId === giveawayRequestId.current) setGiveaways(list);
      void AsyncStorage.setItem(`${GIVEAWAYS_CACHE_KEY}_${platform}_${type}`, JSON.stringify(list));
    } catch (e: any) {
      const message = e?.message || "Could not load giveaways. Check your connection.";
      console.error("Giveaways fetch error:", message);
      if (requestId === giveawayRequestId.current) setErrorMsg(message);
    }
  }

  async function claimGiveaway(item: any) {
    const user = auth.currentUser;
    if (!user && isWeb) return router.push("/login");
    if (!user) return showAlert("Error", "You must be logged in.");

    const id = item.id.toString();
    if (claimedIds.has(id)) return;

    try {
      const gameData = {
        title: item.title,
        thumbnail: item.thumbnail,
        status: "Claimed", // Unified Status
        platforms: item.platforms,
        giveawayUrl: item.open_giveaway_url,
        giveawayType: ["game", "loot", "beta"].includes(String(item.type || "").toLowerCase())
          ? String(item.type).toLowerCase()
          : "other",
        updatedAt: serverTimestamp(),
      };

      // 1. Save to User's Personal Profile (For Profile.tsx)
      await setDoc(doc(db, "users", user.uid, "gameStatus", id), gameData);

      showAlert("Success", "Game added to your Profile!");
    } catch (e) {
      showAlert("Error", "Could not save game.");
    }
  }

  const handleShare = async (item: any) => {
    try {
      if (isWeb) {
        await navigator.clipboard.writeText(item.open_giveaway_url);
        return showAlert("Link copied",item.title);
      }
      await Share.share({
        message: `🔥 FREE GAME: ${item.title}\nClaim it here: ${item.open_giveaway_url}`,
      });
    } catch (error) {
      showAlert(isWeb ? "Copy this link" : "Error", isWeb ? item.open_giveaway_url : "Could not share.");
    }
  };

  const filteredGiveaways = useMemo(() => {
    return giveaways.filter((g) => {
      if (filterSexualContent && isSexualContentGame({ title: g.title })) return false;
      return !search.trim() || g.title.toLowerCase().includes(search.toLowerCase());
    });
  }, [search, giveaways, filterSexualContent]);

  const giveawaySections = useMemo(() => {
    const sections = [
      { title: "Games", type: "game" },
      { title: "DLC & Loot", type: "loot" },
      { title: "Other offers", type: "other" },
    ];
    return sections.map((section) => ({
      title: section.title,
      data: filteredGiveaways.filter((item) => {
        const itemType = String(item.type || "other").toLowerCase();
        return section.type === "other"
          ? itemType !== "game" && itemType !== "loot"
          : itemType === section.type;
      }),
    })).filter((section) => section.data.length > 0);
  }, [filteredGiveaways]);

  if (isWeb) return <main className="store offers">
    <div className="store-inner">
      <div className="toolbar">
        <h1>Giveaways</h1>
        <label className="search">
          <Ionicons name="search" size={20} color="currentColor"/>
          <input type="search" aria-label="Search giveaways" placeholder="Search giveaways…" value={search} onChange={e => setSearch(e.target.value)}/>
        </label>
        <select aria-label="Platform" value={platform} onChange={e => setPlatform(e.target.value)}>
          <option value="all">All platforms</option>
          <option value="pc">PC</option>
          <option value="steam">Steam</option>
          <option value="epic-games-store">Epic Games</option>
          <option value="gog">GOG</option>
          <option value="ps4">PlayStation 4</option>
          <option value="xbox-one">Xbox One</option>
          <option value="switch">Nintendo Switch</option>
        </select>
      </div>
      <div className="choices" role="group" aria-label="Offer type">
        {[["all","All offers"],["game","Games"],["loot","DLC & loot"],["beta","Beta access"]].map(([value,label]) =>
          <button key={value} aria-pressed={type === value} onClick={() => setType(value)}>{label}</button>)}
      </div>
      <div role="status">
        {loading ? "Checking giveaways…" : errorMsg ? <button onClick={() => {
          setLoading(true);
          const request = ++giveawayRequestId.current;
          void fetchGiveaways(request).finally(() => {if (request === giveawayRequestId.current) setLoading(false);});
        }}>Couldn’t refresh giveaways · Retry</button> : !giveawaySections.length ? "No giveaways match right now." : null}
      </div>
      {giveawaySections.map(section => <section key={section.title}>
        <div className="line"><h2>{section.title}</h2><span>{section.data.length} offers</span></div>
        <div className="offer-grid">
          {section.data.map(item => {
            const claimed = claimedIds.has(String(item.id));
            return <article className="offer" key={item.id}>
              <a href={item.open_giveaway_url} target="_blank" rel="noopener noreferrer" aria-label={"Open "+item.title}><img className="giveaway-art" src={item.thumbnail} loading="lazy" alt=""/></a>
              <div className="offer-body">
                <small>{item.platforms}</small>
                <h3>{item.title}</h3>
                {item.end_date && item.end_date !== "N/A" && <small>Ends {item.end_date.split(" ")[0]}</small>}
                <div className="offer-actions">
                  <a className="primary" href={item.open_giveaway_url} target="_blank" rel="noopener noreferrer">Open offer ↗</a>
                  <button disabled={claimed} onClick={() => void claimGiveaway(item)}>{claimed ? "✓ Claimed" : "Mark claimed"}</button>
                  <button title="Copy link" aria-label={"Copy link for "+item.title} onClick={() => void handleShare(item)}><Ionicons name="copy-outline" color="currentColor" size={16}/></button>
                </div>
              </div>
            </article>;
          })}
        </div>
      </section>)}
      <small>Giveaways provided by GamerPower</small>
    </div>
  </main>;

  return (
    <View style={styles.container}>
      <GamingBackdrop />
      <View style={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 2 }}>
        <Text style={{ color: colors.text, fontSize: 27, fontWeight: "900", letterSpacing: -0.4 }}>Free to claim</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 3 }}>Find games and offers before they end.</Text>
      </View>
      <View style={[styles.topBar, { marginTop: 4, paddingHorizontal: 18, paddingVertical: 12 }]}>
        <Pressable style={styles.notificationBtn} onPress={openAlerts} accessibilityLabel="Alerts">
          <Ionicons name={notificationSettings.giveawayAlerts ? "notifications" : "notifications-outline"} size={20} color={notificationSettings.giveawayAlerts ? themeColors.onAccent : themeColors.accentText} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Filter giveaways" style={styles.filterBtn} onPress={() => setFiltersOpen((p) => !p)}>
          <Ionicons name="filter" size={20} color={themeColors.onAccent} />
        </Pressable>
        <TextInput
          placeholder="Search free games..."
          placeholderTextColor={themeColors.muted}
          value={search}
          onChangeText={setSearch}
          style={styles.search}
        />
      </View>



      {errorMsg && (
        <Pressable style={styles.errorBanner} onPress={() => {
          const requestId = ++giveawayRequestId.current;
          setLoading(true);
          void fetchGiveaways(requestId).finally(() => {
            if (requestId === giveawayRequestId.current) setLoading(false);
          });
        }}>
          <Ionicons name="alert-circle" size={16} color={themeColors.danger} />
          <Text style={styles.errorText}>{errorMsg} — try again</Text>
        </Pressable>
      )}

      {filtersOpen && (
        <View style={styles.filterBar}>
          <Dropdown 
            label="Platform" value={platform} onChange={setPlatform} 
            options={[{ label: "All", value: "all" }, { label: "PC", value: "pc" }, { label: "Steam", value: "steam" }, { label: "Epic Games", value: "epic-games-store" }]} 
          />
          <Dropdown 
            label="Type" value={type} onChange={setType} 
            options={[{ label: "All categories", value: "all" }, { label: "Games", value: "game" }, { label: "DLC & Loot", value: "loot" }, { label: "Other offers", value: "beta" }]}
          />
        </View>
      )}

      <SectionList
        sections={giveawaySections}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={{ paddingBottom: 100, paddingHorizontal: 15 }}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.categoryHeading}>
            <Text style={styles.categoryHeadingText}>{section.title}</Text>
            <Text style={styles.categoryCount}>{section.data.length}</Text>
          </View>
        )}
        ListEmptyComponent={
          loading ? (
            <GamePalLoader size={108} label="Fetching free games" fullScreen={false} />
          ) : !errorMsg ? <Text style={styles.emptyText}>No giveaways match right now.</Text> : null
        }
        renderItem={({ item }) => {
          const isClaimed = claimedIds.has(item.id.toString());
          return (
            <View style={[styles.card, { marginHorizontal: 0, borderRadius: 20, padding: 10, backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Image source={{ uri: item.thumbnail }} style={[styles.image, { width: 96, height: 102, borderRadius: 14 }]} contentFit="cover" cachePolicy="memory-disk" />
                <View style={styles.cardContent}>
                <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.platform}>{item.platforms}</Text>
                
                <View style={styles.actionRow}>
                  {isClaimed ? (
                    <View style={[styles.button, styles.claimed]}>
                      <Ionicons name="checkmark-circle" size={14} color={themeColors.textSecondary} />
                      <Text style={[styles.buttonText, { color: '#ccc', marginLeft: 4 }]}>Claimed</Text>
                    </View>
                  ) : (
                    <Pressable style={[styles.button, { backgroundColor: "#2ecc71" }]} onPress={() => claimGiveaway(item)}>
                      <Text style={styles.buttonText}>Claim</Text>
                    </Pressable>
                  )}
                  
                  <Pressable style={styles.button} onPress={() => Linking.openURL(item.open_giveaway_url)}>
                    <Text style={styles.buttonText}>Open</Text>
                  </Pressable>

                  <Pressable accessibilityRole="button" accessibilityLabel="Share giveaway" style={[styles.button, styles.shareBtn]} onPress={() => handleShare(item)}>
                    <Ionicons name="share-social" size={16} color={themeColors.text} />
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: "#121212" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#121212" },
  loadingText: { color: "#fff", marginTop: 15, fontSize: 14, fontWeight: "600" },
  topBar: { flexDirection: "row", alignItems: "center", padding: 15, gap: 10, marginTop: 40 },
  notificationBtn: { backgroundColor: "#262626", borderRadius: 10, padding: 12 },
  search: { flex: 1, backgroundColor: "#1e1e1e", color: "#fff", padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#333' },
  filterBtn: { backgroundColor: "#f5c518", borderRadius: 10, padding: 12 },
  filterBar: { paddingHorizontal: 15, paddingBottom: 10 },
  filterLabel: { color: "#aaa", fontSize: 11, marginBottom: 4 },
  dropdown: { backgroundColor: "#1e1e1e", borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#333' },
  dropdownText: { color: "#fff" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "center", alignItems: "center" },
  modalBox: { width: "88%", maxWidth: 420, maxHeight: "88%", backgroundColor: "#1e1e1e", borderRadius: 12, padding: 10 },
  notificationTitle: { color: "#fff", fontSize: 18, fontWeight: "800", paddingHorizontal: 12, paddingTop: 10 },
  notificationSubtitle: { color: "#aaa", fontSize: 12, lineHeight: 18, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4 },
  notificationGroupTitle: { color: "#f5c518", fontSize: 12, fontWeight: "800", paddingHorizontal: 12, paddingTop: 14, paddingBottom: 4 },
  option: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: "#333", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  optionText: { color: "#fff", fontSize: 16 },
  primaryButton: { minHeight: 46, backgroundColor: "#f5c518", borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  primaryButtonText: { color: "#111", fontSize: 14, fontWeight: "800" },
  errorBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#2a1414", marginHorizontal: 15, marginBottom: 10, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#442020" },
  errorText: { color: "#ff8888", fontSize: 12, flex: 1 },
  emptyText: { color: "#666", textAlign: "center", marginTop: 40, fontSize: 13 },
  categoryHeading: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 18, marginBottom: 9, paddingHorizontal: 2 },
  categoryHeadingText: { color: "#fff", fontSize: 18, fontWeight: "800" },
  categoryCount: { color: "#111", backgroundColor: "#f5c518", borderRadius: 10, overflow: "hidden", minWidth: 22, textAlign: "center", paddingHorizontal: 6, paddingVertical: 2, fontSize: 11, fontWeight: "800" },
  card: { flexDirection: "row", backgroundColor: "#1e1e1e", borderRadius: 12, marginBottom: 12, padding: 12, marginHorizontal: 15, borderWidth: 1, borderColor: '#2a2a2a' },
  image: { width: 85, height: 85, borderRadius: 8, marginRight: 12 },
  title: { color: "#fff", fontWeight: "bold", fontSize: 15 },
  platform: { color: "#f5c518", fontSize: 11, marginVertical: 5 },
  cardContent: { flex: 1, minWidth: 0 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 10 },
  button: { backgroundColor: "#f5c518", paddingVertical: 8, borderRadius: 8, paddingHorizontal: 11, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  buttonText: { color: "#000", fontWeight: "bold", fontSize: 12 },
  claimed: { backgroundColor: "#333", borderWidth: 1, borderColor: '#444' },
  shareBtn: { width: 38, height: 36, paddingHorizontal: 0, backgroundColor: "#1e1e1e", borderWidth: 1, borderColor: "#444" },
});
