import AsyncStorage from "@react-native-async-storage/async-storage";
import { useIsFocused } from "@react-navigation/native";
import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { trendingCatalog } from "./game-catalog";
import { isSexualContentGame } from "./content-filter";

type Games = Awaited<ReturnType<typeof trendingCatalog>>;
const key = "@gamepal_trends_v2";
const interval = 15 * 60_000;
const empty: string[] = [];

export function useTrendingGames(hideMature: boolean, preferences: string[] = empty) {
  const focused = useIsFocused();
  const [games, setGames] = useState<Games>([]);
  useEffect(() => {
    if (!focused) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      clearTimeout(timer);
      if (AppState.currentState === "background") return;
      let delay = interval;
      try {
        const cached = JSON.parse(await AsyncStorage.getItem(key) || "null");
        const age = Date.now() - cached?.time;
        if (age >= 0 && age < interval && Array.isArray(cached.games) && cached.games.length) {
          if (!active) return;
          setGames(cached.games);
          timer = setTimeout(refresh, interval - age);
          return;
        }
      } catch { /* Storage may be disabled in the browser. */ }
      if (!active) return;
      try {
        const rows = await trendingCatalog();
        if (!active) return;
        setGames(rows);
        if (rows.length) void AsyncStorage.setItem(key, JSON.stringify({time: Date.now(), games: rows})).catch(() => {});
      } catch {
        if (!active) return;
        setGames([]);
        delay = 2 * 60_000;
      }
      timer = setTimeout(refresh, delay);
    }
    void refresh();
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void refresh();
    });
    return () => { active = false; clearTimeout(timer); listener.remove(); };
  }, [focused]);

  return useMemo(() => {
    const now = Date.now();
    const genres = new Set(preferences.map(name => name.toLowerCase()));
    return games.filter(g => g.thumbnail && (!hideMature || !isSexualContentGame(g)))
      .map((game, rank) => {
        // A release boost fades over 90 days. Live rank remains the main signal.
        const days = game.releaseDate ? (now - Date.parse(game.releaseDate)) / 86400000 : Infinity;
        const recent = days >= 0 && days < 90 ? 18 * (1 - days / 90) : 0;
        const match = game.genres.some(name => genres.has(name.toLowerCase()));
        return { game, score: recent + (match ? 5 : 0) - rank };
      })
      .sort((a,b) => b.score - a.score).map(item => item.game);
  }, [games, hideMature, preferences]);
}
