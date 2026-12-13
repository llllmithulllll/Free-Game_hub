import { catalogDetails } from "@/lib/game-catalog";
import { getGameDeals, type GameDeal } from "@/lib/game-deals";
import { auth, db } from "@/lib/firebase";
import { createThemedStyles, themeColors, useThemedAlert, useAppTheme } from "@/lib/theme";
import { isSexualContentGame, shouldFilterSexualContent } from "@/lib/content-filter";
import GamePalLoader from "@/components/GamePalLoader";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  FlatList,
  Linking,
  Pressable,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";

export default function Details() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const alert = useThemedAlert();
  const web = Platform.OS === "web";
  const back = () => router.canGoBack() ? router.back() : router.replace("/");
  const [user, setUser] = useState(auth.currentUser);
  useEffect(() => auth.onAuthStateChanged(setUser), []);
  const { width } = useWindowDimensions();
  const { id, libraryId } = useLocalSearchParams<{id: string; libraryId?: string}>();
  const savedId = libraryId || id;
  const reviewId = libraryId && /^\d+$/.test(libraryId) ? libraryId : id;
  const [error, setError] = useState("");
  const [game, setGame] = useState<any>(null);
  const [screenshots, setScreenshots] = useState<any[]>([]);
  const [deals, setDeals] = useState<GameDeal[]>([]);
  const [dealsLoading, setDealsLoading] = useState(false);
  const [reviews, setReviews] = useState<any[]>([]);
  const [userReview, setUserReview] = useState("");
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const [contentBlocked, setContentBlocked] = useState(false);

  useEffect(() => {
    if (typeof id === "string" && id && !id.includes("/")) {
      setReviews([]);
      setError("");
      setGame(null);
      setStatus(null);
      let active = true;
      void fetchDetails(() => active);
      const q = query(collection(db, "games", reviewId, "reviews"));
      const unsub = onSnapshot(q, (snap) => setReviews(snap.docs.map(d => ({ id: d.id, ...d.data() }))), () => setReviews([]));
      return () => { active = false; unsub(); };
    }
    setLoading(false);
    setError("Choose a game from Discover to see details.");
  }, [id, libraryId, user?.uid]);

  useEffect(() => {
    if (!game?.title) return;
    let active = true;
    const steamAppID = /store\.steampowered\.com\/app\/(\d+)/.exec(game.steamUrl || "")?.[1];
    setDealsLoading(true);
    getGameDeals({ title: game.title, steamAppID })
      .then(result => { if (active) setDeals(result); })
      .catch(() => { if (active) setDeals([]); })
      .finally(() => { if (active) setDealsLoading(false); });
    return () => { active = false; };
  }, [game?.id]);

  async function fetchDetails(isActive: () => boolean) {
    try {
      setLoading(true);
      setContentBlocked(false);
      const data = await catalogDetails(id);
      let hideSexualContent = true;
      if (auth.currentUser) {
        const [profileSnap, preferencesSnap] = await Promise.all([
          getDoc(doc(db, "users", auth.currentUser.uid)),
          getDoc(doc(db, "users", auth.currentUser.uid, "preferences", "data")),
        ]);
        hideSexualContent = shouldFilterSexualContent(
          profileSnap.exists() ? profileSnap.data().dateOfBirth : null,
          preferencesSnap.exists() ? preferencesSnap.data().sexualContentFilter : undefined,
        );
      }
      if (!isActive()) return;
      if (hideSexualContent && isSexualContentGame(data)) {
        setContentBlocked(true);
        return;
      }
      
      setScreenshots(data.screenshots);
      setGame({...data, genre:data.genres.join(", "), description:data.description || "No description available."});
      if (auth.currentUser) {
        const snap = await getDoc(doc(db, "users", auth.currentUser.uid, "gameStatus", savedId));
        if (isActive() && snap.exists()) setStatus(snap.data().status);
      }
    } catch (e) { 
      if (isActive()) setError(e instanceof Error ? e.message : "Could not load game details."); 
    } finally { 
      if (isActive()) setLoading(false); 
    }
  }

  const submitReview = async () => {
    if (!auth.currentUser) return router.push("/login");
    if (!userReview.trim()) return;
    try {
    await addDoc(collection(db, "games", reviewId, "reviews"), {
      text: userReview,
      userName: auth.currentUser.displayName || "Gamer",
      userId: auth.currentUser.uid,
      createdAt: serverTimestamp(),
    });
    setUserReview("");
    } catch { alert("Review not saved","Please check your connection and try again."); }
  };

  const handleShare = async () => {
    if (web) {
      const link = new URL("/details",window.location.origin);
      link.searchParams.set("id",id);
      try {
        await navigator.clipboard.writeText(link.href);
        alert("Link copied",game.title);
      } catch { alert("Copy this link",link.href); }
      return;
    }
    await Share.share({ message: `Check out ${game.title}!\n${game.website || 'https://www.igdb.com'}` });
  };

  const updateStatus = async (newStatus: string) => {
    if (!auth.currentUser) return router.push("/login");
    try {
    await setDoc(doc(db, "users", auth.currentUser.uid, "gameStatus", savedId), {
      status: newStatus,
      title: game.title,
      thumbnail: game.thumbnail || null,
      updatedAt: serverTimestamp(),
    }, { merge: true });
    setStatus(newStatus);
    } catch { alert("Library update failed","Check your connection and try again."); }
  };

  if (loading) return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Pressable onPress={back} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Go back">
        <Ionicons name="arrow-back" size={20} color={colors.accentText} />
        <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
      </Pressable>
      <GamePalLoader size={130} label="Loading game details" />
    </View>
  );
  if (contentBlocked) {
    return (
      <View style={[styles.page, { backgroundColor: colors.background, flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }]}>
        <Pressable onPress={back} style={[styles.backButton, styles.blockedBackButton]} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={20} color={colors.accentText} />
          <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
        </Pressable>
        <Ionicons name="eye-off-outline" size={42} color={themeColors.accentText} />
        <Text style={[styles.sectionTitle, { textAlign: "center", marginTop: 16 }]}>This game is hidden by your content filter</Text>
        <Text style={[styles.meta, { textAlign: "center", marginTop: 8 }]}>You can manage the sexual-content filter in Profile settings.</Text>
      </View>
    );
  }
  if (!game) return <View style={styles.page}><Text style={styles.desc}>{error || "Game unavailable."}</Text><Pressable onPress={back}><Text style={styles.backText}>Go back</Text></Pressable></View>;

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Image source={{ uri: game.thumbnail }} style={StyleSheet.absoluteFillObject} contentFit="cover" blurRadius={42} cachePolicy="memory-disk" />
      <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: colors.overlay }]} />
      <View style={styles.topBar}>
        <View style={[styles.topBarInner, Platform.OS === "web" && { maxWidth: 1160, width: "100%" }]}>
          <Pressable onPress={back} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Go back">
            <Ionicons name="arrow-back" size={20} color={colors.accentText} />
            <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
          </Pressable>
        </View>
      </View>
      <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailScrollContent}>
      <View style={[styles.content, Platform.OS === "web" && { width: "100%", maxWidth: 1160, alignSelf: "center" }]}>
        <View style={[styles.hero, { height: Platform.OS === "web" ? Math.min(420, Math.max(260, width * 0.26)) : 250 }, Platform.OS !== "web" && { marginHorizontal: -20, width: width, borderRadius: 0, marginTop: 0 }]}>
          <Image source={{ uri: game.thumbnail }} style={styles.heroBlur} contentFit="cover" blurRadius={28} cachePolicy="memory-disk" />
          <View style={[styles.heroShade, { backgroundColor: colors.overlay }]} />
          <Image source={{ uri: game.thumbnail }} style={styles.banner} contentFit="contain" cachePolicy="memory-disk" />
        </View>
        <View style={[styles.headerRow, web && {marginTop:16}]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{game.title}</Text>
            <Text style={styles.meta}>{game.genre}</Text>
          </View>
          <Pressable accessibilityLabel={web ? "Copy game link" : "Share game"} accessibilityRole="button" style={styles.shareButton} onPress={handleShare}>
            <Ionicons name={web ? "copy-outline" : "share-social"} size={20} color={themeColors.accentText} />
          </Pressable>
        </View>

        {screenshots.length > 0 && <>
          <Text style={styles.sectionTitle}>Screenshots</Text>
          <FlatList
            horizontal
            data={screenshots}
            keyExtractor={(item, index) => index.toString()}
            showsHorizontalScrollIndicator={web}
            renderItem={({ item }) => <Image source={{ uri: item.image }} style={[styles.screenshot, Platform.OS !== "web" && { width: Math.min(width * 0.68, 280), height: 158, borderRadius: 16 }]} contentFit="cover" />}
          />
        </>}

        <Text style={styles.sectionTitle}>My library</Text>
        {web && !user ? <Text accessibilityRole="link" onPress={() => router.push("/login")} style={styles.backText}>Sign in to track this game</Text> : <View style={styles.statusRow}>
          {["To Play", "Playing", "Completed"].map((s) => (
            <Pressable key={s} onPress={() => updateStatus(s)} style={[styles.statusTab, status === s && styles.statusTabActive, Platform.OS !== "web" && { borderRadius: 14, paddingVertical: 12 }]}>
              <Text style={[styles.statusTabText, status === s && styles.statusTabTextActive]}>{s}</Text>
            </Pressable>
          ))}
        </View>}

        {typeof game.rating === "number" && <Text style={styles.meta}>IGDB player rating · {Math.round(game.rating)}/100</Text>}
        <Text style={styles.sectionTitle}>About</Text>
        <Text style={styles.desc}>{game.description}</Text>

        <Text style={styles.sectionTitle}>Game information</Text>
        <View style={[styles.infoPanel, { backgroundColor: colors.surface, borderColor: colors.border }, Platform.OS !== "web" && { borderRadius: 20, padding: 17 }]}>
          {game.platforms.length > 0 && <Text style={[styles.infoText, { color: colors.text }]}><Text style={{ fontWeight: "700" }}>Platforms  </Text>{game.platforms.join(" · ")}</Text>}
          {game.releaseDate && <Text style={[styles.infoText, { color: colors.text }]}><Text style={{ fontWeight: "700" }}>First released  </Text>{game.releaseDate}</Text>}
          {game.gameType && <Text style={[styles.infoText, { color: colors.text }]}><Text style={{ fontWeight: "700" }}>Type  </Text>{game.gameType}</Text>}
          {game.modes.length > 0 && <Text style={[styles.infoText, { color: colors.text }]}><Text style={{ fontWeight: "700" }}>Modes  </Text>{game.modes.join(" · ")}</Text>}
          {game.perspectives.length > 0 && <Text style={[styles.infoText, { color: colors.text }]}><Text style={{ fontWeight: "700" }}>Perspective  </Text>{game.perspectives.join(" · ")}</Text>}
          {game.developers.length > 0 && <Text style={[styles.infoText, { color: colors.text }]}><Text style={{ fontWeight: "700" }}>Developer  </Text>{game.developers.join(" · ")}</Text>}
          {game.publishers.length > 0 && <Text style={[styles.infoText, { color: colors.text }]}><Text style={{ fontWeight: "700" }}>Publisher  </Text>{game.publishers.join(" · ")}</Text>}
        </View>

        <Text style={styles.sectionTitle}>Current PC deals</Text>
        {dealsLoading ? <Text style={[styles.infoText, { color: colors.muted }]}>Checking current offers…</Text>
          : deals.length ? deals.map(deal => <Pressable key={deal.url} onPress={() => Linking.openURL(deal.url)} style={[styles.dealRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.infoText, { color: colors.text, flex: 1 }]}>{deal.store} · {deal.savings}% off</Text>
            <Text style={[styles.infoText, { color: colors.accentText }]}>{deal.currency} {deal.price.toFixed(2)}</Text>
          </Pressable>) : <Text style={[styles.infoText, { color: colors.muted }]}>No matching PC discounts right now.</Text>}
        <Text style={[styles.infoText, { color: colors.muted, fontSize: 11 }]}>Prices are in USD and may vary by region. Deals provided by CheapShark.</Text>

        {game.steamUrl && <Pressable onPress={() => Linking.openURL(game.steamUrl)}><Text style={styles.backText}>PC requirements on Steam ↗</Text></Pressable>}
        <Pressable onPress={() => Linking.openURL(game.website)}><Text style={styles.backText}>View on IGDB ↗</Text></Pressable>
        <Text style={styles.sectionTitle}>Player reviews</Text>
        {web && !user ? <Text accessibilityRole="link" onPress={() => router.push("/login")} style={styles.backText}>Sign in to write a review</Text> : <View style={styles.reviewInputContainer}>
          <TextInput 
            style={styles.reviewInput} 
            placeholder="Write a review..." 
            placeholderTextColor={themeColors.muted}
            value={userReview} 
            onChangeText={setUserReview} 
            multiline 
          />
          <Pressable style={styles.sendBtn} onPress={submitReview}>
            <Ionicons name="send" size={18} color={themeColors.onAccent} />
          </Pressable>
        </View>}

        {reviews.map((rev) => (
          <View key={rev.id} style={styles.reviewCard}>
            <Text style={styles.reviewUser}>{rev.userName}</Text>
            <Text style={styles.reviewText}>{rev.text}</Text>
          </View>
        ))}

        <View style={{ height: 50 }} />
      </View>
      </ScrollView>
    </View>
  );
}

const styles = createThemedStyles({
  page: { flex: 1, width: "100%", backgroundColor: "#121212" },
  topBar: { width: "100%", backgroundColor: "#121212", borderBottomWidth: 1, borderBottomColor: "#292929", zIndex: 2 },
  topBarInner: { minHeight: 58, width: "100%", alignSelf: "center", justifyContent: "center", paddingHorizontal: 20 },
  backButton: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 9, minHeight: 42, paddingHorizontal: 12, borderRadius: 13, backgroundColor: "#1e1e1e" },
  blockedBackButton: { position: "absolute", top: 20, left: 20 },
  backText: { color: "#f5c518", fontSize: 14, fontWeight: "700" },
  detailScroll: { flex: 1, width: "100%", backgroundColor: "transparent" },
  detailScrollContent: { width: "100%", paddingBottom: 20 },
  content: { width: "100%", paddingHorizontal: 20, paddingBottom: 20, backgroundColor: "#121212" },
  hero: { position: "relative", width: "100%", alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: 18, backgroundColor: "#1e1e1e", marginTop: 14 },
  heroBlur: { position: "absolute", top: -30, left: -30, right: -30, bottom: -30, opacity: 0.72 },
  heroShade: { ...StyleSheet.absoluteFillObject },
  banner: { width: "100%", height: "100%" },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  title: { color: "#fff", fontSize: 24, fontWeight: "bold" },
  meta: { color: "#f5c518", fontSize: 13, marginTop: 4 },
  infoPanel: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 8 },
  infoText: { fontSize: 13, lineHeight: 19 },
  dealRow: { borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  shareButton: { backgroundColor: "#1e1e1e", padding: 12, borderRadius: 50 },
  statusRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  statusTab: { flex: 1, padding: 10, backgroundColor: '#1e1e1e', borderRadius: 8, borderWidth: 1, borderColor: '#333' },
  statusTabActive: { backgroundColor: '#f5c518', borderColor: '#f5c518' },
  statusTabText: { color: '#aaa', textAlign: 'center', fontSize: 10, fontWeight: 'bold' },
  statusTabTextActive: { color: '#000' },
  sectionTitle: { color: "#fff", fontSize: 16, fontWeight: "bold", marginTop: 25, marginBottom: 12 },
  screenshot: { width: 240, height: 135, borderRadius: 10, marginRight: 12 },
  ratingBox: { backgroundColor: '#1e1e1e', padding: 15, borderRadius: 12 },
  ratingBarRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  ratingLabel: { color: '#aaa', fontSize: 9, width: 80 },
  barBackground: { flex: 1, height: 6, backgroundColor: '#333', borderRadius: 3, marginHorizontal: 10 },
  barFill: { height: '100%', backgroundColor: '#f5c518', borderRadius: 3 },
  ratingPercent: { color: '#fff', fontSize: 10, width: 30 },
  desc: { color: "#ccc", fontSize: 14, lineHeight: 22 },
  reqBox: { backgroundColor: "#1e1e1e", padding: 15, borderRadius: 10, marginTop: 5 },
  reqText: { color: "#888", fontSize: 12, lineHeight: 18 },
  reviewInputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e1e1e', borderRadius: 12, padding: 10, marginBottom: 20 },
  reviewInput: { flex: 1, color: '#fff', maxHeight: 80 },
  sendBtn: { backgroundColor: '#f5c518', padding: 10, borderRadius: 10, marginLeft: 10 },
  reviewCard: { backgroundColor: '#1e1e1e', padding: 15, borderRadius: 12, marginBottom: 10 },
  reviewUser: { color: '#f5c518', fontWeight: 'bold', fontSize: 12, marginBottom: 5 },
  reviewText: { color: '#ccc', fontSize: 13 },
  redditCard: { backgroundColor: '#1a1a1a', padding: 15, borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: '#333' },
  redditTitle: { color: '#fff', fontSize: 13, marginBottom: 5 },
  redditMeta: { color: '#f5c518', fontSize: 10, fontWeight: 'bold' }
});
