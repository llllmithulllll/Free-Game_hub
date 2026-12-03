import { getGameDeals, getIndiaDeals, type GameDeal } from "@/lib/game-deals";
import { useAppTheme } from "@/lib/theme";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Linking, Platform, Pressable, Text, TextInput, View } from "react-native";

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
      setDeals(current => replace ? rows : [...current, ...rows.filter(row => !current.some(existing => existing.url === row.url))]);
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
    const timer = setTimeout(() => {
      setHasMore(true);
      void load(0, query.trim(), true);
    }, query ? 350 : 0);
    return () => clearTimeout(timer);
  }, [query]);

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
      data={deals}
      keyExtractor={item => item.url}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 90, gap: 10, width: "100%", maxWidth: 1000, alignSelf: "center" }}
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(0, query.trim(), true); }}
      onEndReached={() => { if (!loading && hasMore && deals.length > 0) void load(page + 1, query.trim(), false); }}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={!loading ? <Text style={{ color: colors.muted, textAlign: "center", padding: 32 }}>{error || "No matching discounts right now."}</Text> : null}
      ListFooterComponent={loading ? <ActivityIndicator color={colors.accent} style={{ margin: 20 }} /> : error && deals.length ? <Text style={{ color: colors.muted, textAlign: "center" }}>{error}</Text> : null}
      renderItem={({ item }) => <Pressable onPress={() => openDeal(item.url)} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 12, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: Platform.OS === "web" ? 14 : 20 }}>
        {item.thumbnail ? <Image source={{ uri: item.thumbnail }} style={{ width: 92, height: 72, borderRadius: Platform.OS === "web" ? 8 : 13 }} contentFit="cover" /> : <View style={{ width: 92, height: 72, backgroundColor: colors.surfaceRaised, borderRadius: 8 }} />}
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }} numberOfLines={2}>{item.title}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{item.store}</Text>
          <Text style={{ color: colors.accentText, fontWeight: "800" }}>{item.currency} {item.price.toFixed(2)}  ·  {item.savings}% off</Text>
        </View>
        <Ionicons name="open-outline" size={18} color={colors.accentText} />
      </Pressable>}
    />
    <Text style={{ color: colors.muted, textAlign: "center", fontSize: 11, paddingBottom: 6 }}>Deals provided by {source === "india" ? "IsThereAnyDeal" : "CheapShark"}</Text>
  </View>;
}
