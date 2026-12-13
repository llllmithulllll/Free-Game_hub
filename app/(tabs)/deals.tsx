import { useAlerts } from "@/components/Alerts";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { showLocalNotification } from "@/lib/local-notifications";
import { getGameDeals, getIndiaDeals, isWebGameDeal, type GameDeal } from "@/lib/game-deals";
import { useAppTheme } from "@/lib/theme";
import { Ionicons } from "@expo/vector-icons";
import DealArtwork from "@/components/DealArtwork";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, FlatList, Linking, Platform, Pressable, Text, TextInput, View } from "react-native";

const preferred = ["Steam", "GOG", "Epic Games Store", "Humble Store", "Fanatical", "GreenManGaming"];
const priority = (name: string) => preferred.includes(name) ? preferred.indexOf(name) : preferred.length;

export default function Deals() {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState("");
  const [deals, setDeals] = useState<GameDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [source, setSource] = useState<"india" | "global">("global");
  const [market,setMarket] = useState(Platform.OS === "web" ? "global" : "india");
  const remoteQuery = Platform.OS === "web" && market === "india" ? "" : query.trim();
  const [store, setStore] = useState("");
  const { settings, openAlerts } = useAlerts();
  const alerts = Platform.OS !== "web" && settings.deals;
  const stores = useMemo(() => [...new Set(deals.map(row => row.store))].sort((a,b) => priority(a)-priority(b) || a.localeCompare(b)), [deals]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const relevance = (title: string) => {
      if (!term) return 0;
      const normalized = title.toLowerCase();
      return normalized === term ? 2 : Number(normalized.startsWith(term));
    };
    const ranked = deals.filter(row => (!store || row.store === store) && (Platform.OS !== "web" || market !== "india" || row.title.toLowerCase().includes(term))).sort((a, b) =>
      relevance(b.title) - relevance(a.title) || b.savings - a.savings || priority(a.store) - priority(b.store));
    if (store) return ranked;
    const picks: GameDeal[] = [];
    const titles = new Set<string>();
    for (const row of ranked) {
      const title = row.title.toLowerCase();
      if (titles.has(title)) continue;
      titles.add(title);
      picks.push(row);
      if (Platform.OS !== "web" && picks.length === 8) break;
    }
    return picks;
  }, [deals, store, query, market]);
  const requestId = useRef(0);

  const load = async (nextPage: number, search: string, replace: boolean) => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      let rows: GameDeal[];
      let nextSource: "india" | "global" = "global";
      if (market === "india" && !search && (nextPage === 0 || source === "india")) {
        try {
          rows = await getIndiaDeals(nextPage);
          nextSource = "india";
        } catch (indiaError) {
          if (nextPage > 0 || Platform.OS === "web") throw indiaError;
          rows = await getGameDeals({ page: nextPage, search });
        }
      } else {
        rows = await getGameDeals({ page: nextPage, search });
      }
      if (id !== requestId.current) return;
      const fullPage = rows.length === 30;
      if (Platform.OS === "web") rows = rows.filter(isWebGameDeal);
      setSource(nextSource);
      setDeals(current => {
        if (replace) return rows;
        const existing = new Set(current.map(row => row.url));
        return [...current, ...rows.filter(row => !existing.has(row.url))];
      });
      if (Platform.OS !== "web" && alerts && !search && nextPage === 0 && nextSource === "india" && rows.length) {
        const seen: string[] = JSON.parse(await AsyncStorage.getItem("deals.seen") || "[]");
        const key = (row: GameDeal) => JSON.stringify([row.url,row.price]);
        const fresh = rows.find(row => !seen.includes(key(row)));
        if (id !== requestId.current) return;
        await AsyncStorage.setItem("deals.seen", JSON.stringify([...new Set([...rows.map(key), ...seen])].slice(0, 500)));
        if (seen.length && fresh) await showLocalNotification("New India deal", fresh.title + " · " + fresh.currency + " " + fresh.price + " at " + fresh.store, { url: "/(tabs)/deals" });
      }
      setPage(nextPage);
      setHasMore(fullPage);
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
    setLoading(true);
    setDeals([]);
    setStore("");
    const timer = setTimeout(() => {
      setHasMore(true);
      void load(0, remoteQuery, true);
    }, remoteQuery ? 350 : 0);
    return () => clearTimeout(timer);
  }, [remoteQuery, market, alerts]);

  const openDeal = (url: string) => {
    if (url.startsWith("https://")) void Linking.openURL(url);
  };

  if (Platform.OS === "web") return <main className="store offers">
    <div className="store-inner">
      <div className="toolbar">
        <h1>Game deals</h1>
        <label className="search">
          <Ionicons name="search" size={20} color="currentColor"/>
          <input type="search" placeholder={market === "india" ? "Search loaded India deals…" : "Search discounted PC games…"} aria-label="Search deals" value={query} onChange={e => setQuery(e.target.value)}/>
        </label>
        <select aria-label="Deal market" value={market} onChange={e => setMarket(e.target.value)}><option value="global">International</option><option value="india">India</option></select>
      </div>
      <p className="market">{market === "india" ? "India · Prices in each store’s currency" : "International PC offers · Prices in USD"}</p>
      <div className="choices" role="group" aria-label="Filter by store">
        {["", ...stores].map(name => <button key={name} aria-pressed={name === store} onClick={() => setStore(name)}>{name || "Top picks"}</button>)}
      </div>
      <div className="offer-grid">
        {visible.map(item => <a className="offer" key={item.url} href={item.url} target="_blank" rel="noopener noreferrer">
          <DealArtwork key={item.title + item.thumbnail} title={item.title} thumbnail={item.thumbnail} wide/>
          <div className="offer-body">
            <small>{item.store} ↗</small>
            <h3>{item.title}</h3>
            {item.voucher && <small>Code {item.voucher}</small>}
            <div className="price">
              <strong>{item.currency} {item.price.toFixed(2)}</strong>
              {item.regularPrice !== null && <del>{item.regularPrice.toFixed(2)}</del>}
              <b>−{item.savings}%</b>
            </div>
          </div>
        </a>)}
      </div>
      <div role="status">
        {loading ? "Checking deals…" : error ? <button onClick={() => void load(deals.length ? page+1 : 0,remoteQuery,!deals.length)}>Couldn’t load deals · Retry</button>
          : !visible.length ? "No matching discounts right now." : null}
      </div>
      {!loading && !error && hasMore && <button className="more" onClick={() => void load(page+1,remoteQuery,false)}>Load more offers</button>}
      <small>Deals provided by {market === "india" ? "IsThereAnyDeal" : "CheapShark"}</small>
    </div>
  </main>;

  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <View style={{padding:18,gap:12}}>
      <Text style={{ color: colors.text, fontSize: 27, fontWeight: "900", letterSpacing: -0.4 }}>Game deals</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 14 }}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput accessibilityLabel="Search deals" value={query} onChangeText={setQuery} placeholder="Search discounted PC games" placeholderTextColor={colors.muted} style={{ flex: 1, minHeight: 48, color: colors.text }} />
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
        <Pressable onPress={openAlerts}><Text style={{ color: colors.accentText, paddingVertical: 8 }}>India deal alerts · {alerts ? "On" : "Off"}</Text></Pressable>
      </View>}
      data={visible}
      keyExtractor={item => item.url}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 90, gap: 10, width: "100%", maxWidth: 1000, alignSelf: "center" }}
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(0, remoteQuery, true); }}
      
      onEndReachedThreshold={0.4}
      ListEmptyComponent={!loading ? <Text style={{ color: colors.muted, textAlign: "center", padding: 32 }}>{error ? "Couldn’t load deals. " : "No matching discounts right now."}{!!error && <Text accessibilityRole="button" onPress={() => void load(0,query.trim(),true)} style={{color:colors.accentText}}>Try again</Text>}</Text> : null}
      ListFooterComponent={loading ? <ActivityIndicator color={colors.accent} style={{ margin: 20 }} /> : error && deals.length ? <Text style={{ color: colors.muted, textAlign: "center" }}>{error} <Text accessibilityRole="button" onPress={() => void load(page+1,remoteQuery,false)}>Retry</Text></Text> : hasMore && deals.length ? <Pressable onPress={() => void load(page + 1, query.trim(), false)}><Text style={{ color: colors.accentText, textAlign: "center", padding: 14 }}>Load more offers</Text></Pressable> : null}
      renderItem={({ item }) => <Pressable accessibilityRole="link" onPress={() => openDeal(item.url)} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 12, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 20 }}>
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
