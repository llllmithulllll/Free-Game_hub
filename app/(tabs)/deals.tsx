import AsyncStorage from "@react-native-async-storage/async-storage";
import { requestLocalNotificationPermission, showLocalNotification } from "@/lib/local-notifications";
import { getGameDeals, getIndiaDeals, type GameDeal } from "@/lib/game-deals";
import { useAppTheme } from "@/lib/theme";
import { Ionicons } from "@expo/vector-icons";
import DealArtwork from "@/components/DealArtwork";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, FlatList, Linking, Platform, Pressable, Text, TextInput, View } from "react-native";

const preferred = ["Steam", "GOG", "Epic Games Store", "Humble Store", "Fanatical", "GreenManGaming"];
const priority = (name: string) => preferred.includes(name) ? preferred.indexOf(name) : preferred.length;

export default function Deals() {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState("");
  const [deals, setDeals] = useState<GameDeal[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [source, setSource] = useState<"india" | "global">("global");
  const [store, setStore] = useState("");
  const [alerts, setAlerts] = useState(false);
  const stores = useMemo(() => [...new Set(deals.map(row => row.store))].sort((a,b) => priority(a)-priority(b) || a.localeCompare(b)), [deals]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const relevance = (title: string) => {
      if (!term) return 0;
      const normalized = title.toLowerCase();
      return normalized === term ? 2 : Number(normalized.startsWith(term));
    };
    const ranked = deals.filter(row => !store || row.store === store).sort((a, b) =>
      relevance(b.title) - relevance(a.title) || b.savings - a.savings || priority(a.store) - priority(b.store));
    if (store) return ranked;
    const picks: GameDeal[] = [];
    const titles = new Set<string>();
    for (const row of ranked) {
      const title = row.title.toLowerCase();
      if (titles.has(title)) continue;
      titles.add(title);
      picks.push(row);
      if (picks.length === 8) break;
    }
    return picks;
  }, [deals, store, query]);
  useEffect(() => { void AsyncStorage.getItem("deals.alerts").then(v => setAlerts(v === "on")).catch(() => {}); }, []);
  const toggleAlerts = async () => {
    if (!alerts && !await requestLocalNotificationPermission()) {
      Alert.alert("Enable deal alerts", "Allow notifications in your device settings.");
      return;
    }
    await AsyncStorage.removeItem("deals.seen");
    await AsyncStorage.setItem("deals.alerts", alerts ? "off" : "on");
    setAlerts(!alerts);
  };
  const requestId = useRef(0);

  const load = async (nextPage: number, search: string, replace: boolean) => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      let rows: GameDeal[];
      let nextSource: "india" | "global" = "global";
      if (Platform.OS !== "web" && !search && (nextPage === 0 || source === "india")) {
        try {
          rows = await getIndiaDeals(nextPage);
          nextSource = "india";
        } catch (indiaError) {
          if (nextPage > 0) throw indiaError;
          rows = await getGameDeals({ page: nextPage, search });
        }
      } else {
        rows = await getGameDeals({ page: nextPage, search });
      }
      if (id !== requestId.current) return;
      setSource(nextSource);
      setDeals(current => {
        if (replace) return rows;
        const existing = new Set(current.map(row => row.url));
        return [...current, ...rows.filter(row => !existing.has(row.url))];
      });
      if (alerts && !search && nextPage === 0 && nextSource === "india" && rows.length) {
        const seen: string[] = JSON.parse(await AsyncStorage.getItem("deals.seen") || "[]");
        const key = (row: GameDeal) => JSON.stringify([row.url,row.price]);
        const fresh = rows.find(row => !seen.includes(key(row)));
        if (id !== requestId.current) return;
        await AsyncStorage.setItem("deals.seen", JSON.stringify([...new Set([...rows.map(key), ...seen])].slice(0, 500)));
        if (seen.length && fresh) await showLocalNotification("New India deal", fresh.title + " · " + fresh.currency + " " + fresh.price + " at " + fresh.store, { url: "/(tabs)/deals" });
      }
      setPage(nextPage);
      setHasMore(rows.length === 30);
    } catch (cause) {
      if (id === requestId.current) {
        setHasMore(false);
        setError(cause instanceof Error ? cause.message : "Could not load deals.");
      }
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    requestId.current += 1;
    setDeals([]);
    setStore("");
    const timer = setTimeout(() => {
      setHasMore(true);
      void load(0, query.trim(), true);
    }, query ? 350 : 0);
    return () => clearTimeout(timer);
  }, [query, alerts]);

  const openDeal = (url: string) => {
    if (url.startsWith("https://")) void Linking.openURL(url);
  };

  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <View style={{ padding: Platform.OS === "web" ? 16 : 18, gap: 12 }}>
      <Text style={{ color: colors.text, fontSize: 27, fontWeight: "900", letterSpacing: -0.4 }}>Game deals</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: Platform.OS === "web" ? 12 : 16, paddingHorizontal: 14 }}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search discounted PC games" placeholderTextColor={colors.muted} style={{ flex: 1, minHeight: 48, color: colors.text }} />
      </View>
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{source === "india" ? "India market · prices shown in the store’s currency" : "International PC offers · USD prices may differ in India"}{query ? " · Search uses international offers" : ""}</Text>
    </View>
    <FlatList
      ListHeaderComponent={<View style={{ gap: 10 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {["", ...stores].map(name => <Pressable key={name} onPress={() => setStore(name)} accessibilityRole="button" accessibilityState={{ selected: name === store }} style={{ padding: 10, borderRadius: 12, borderWidth: 1, borderColor: name === store ? colors.accent : colors.border }}>
            <Text style={{ color: colors.text }}>{name || "Top picks"}</Text>
          </Pressable>)}
        </ScrollView>
        {Platform.OS !== "web" && <Pressable onPress={() => void toggleAlerts().catch(() => Alert.alert("Could not save alert setting"))}><Text style={{ color: colors.accentText, paddingVertical: 8 }}>India deal alerts · {alerts ? "On" : "Off"}</Text></Pressable>}
      </View>}
      data={visible}
      keyExtractor={item => item.url}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 90, gap: 10, width: "100%", maxWidth: 1000, alignSelf: "center" }}
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(0, query.trim(), true); }}
      
      onEndReachedThreshold={0.4}
      ListEmptyComponent={!loading ? <Text style={{ color: colors.muted, textAlign: "center", padding: 32 }}>{error || "No matching discounts right now."}</Text> : null}
      ListFooterComponent={loading ? <ActivityIndicator color={colors.accent} style={{ margin: 20 }} /> : error && deals.length ? <Text style={{ color: colors.muted, textAlign: "center" }}>{error}</Text> : hasMore && deals.length ? <Pressable onPress={() => void load(page + 1, query.trim(), false)}><Text style={{ color: colors.accentText, textAlign: "center", padding: 14 }}>Load more offers</Text></Pressable> : null}
      renderItem={({ item }) => <Pressable onPress={() => openDeal(item.url)} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 12, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: Platform.OS === "web" ? 14 : 20 }}>
        <DealArtwork key={item.title + (item.thumbnail || "")} title={item.title} thumbnail={item.thumbnail} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }} numberOfLines={2}>{item.title}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{item.store}</Text>
          <Text style={{ color: colors.accentText, fontWeight: "800" }}>{item.currency} {item.price.toFixed(2)}  ·  {item.savings}% off{item.voucher ? " · Code " + item.voucher : ""}</Text>
        </View>
        <Ionicons name="open-outline" size={18} color={colors.accentText} />
      </Pressable>}
    />
    <Text style={{ color: colors.muted, textAlign: "center", fontSize: 11, paddingBottom: 6 }}>Deals provided by {source === "india" ? "IsThereAnyDeal" : "CheapShark"}</Text>
  </View>;
}
