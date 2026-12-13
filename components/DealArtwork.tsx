import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { findCatalogGameByTitle } from "@/lib/game-catalog";
import { useAppTheme } from "@/lib/theme";

const covers = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();
const queue: (() => void)[] = [];
let active = 0;

function lookup(title: string) {
  if (covers.has(title)) return Promise.resolve(covers.get(title) ?? null);
  const existing = pending.get(title);
  if (existing) return existing;
  const result = new Promise<string | null>(resolve => {
    async function run() {
      active++;
      try {
        const cover = (await findCatalogGameByTitle(title))?.thumbnail || null;
        if (covers.size >= 300) covers.delete(covers.keys().next().value!);
        covers.set(title, cover);
        resolve(cover);
      } catch {
        resolve(null);
      } finally {
        active--;
        pending.delete(title);
        queue.shift()?.();
      }
    }
    if (active < 2) void run();
    else queue.push(run);
  });
  pending.set(title, result);
  return result;
}

export default function DealArtwork({ title, thumbnail, wide }: { title: string; thumbnail?: string; wide?: boolean }) {
  const { colors } = useAppTheme();
  const [uri, setUri] = useState(thumbnail || covers.get(title) || "");
  const [failed, setFailed] = useState("");
  useEffect(() => {
    let current = true;
    if (!thumbnail || failed === thumbnail) {
      void lookup(title).then(cover => { if (current) setUri(cover || ""); });
    }
    return () => { current = false; };
  }, [title, thumbnail, failed]);
  if (wide) return <div className="deal-art">
    {uri && uri !== failed ? <>
      <img src={uri} alt="" loading="lazy" className="blur"/>
      <img src={uri} alt="" loading="lazy" onError={() => setFailed(uri)}/>
    </> : <Ionicons name="game-controller-outline" size={54} color={colors.accentText}/>}
  </div>;
  return <View accessible={false} style={{ width: 92, height: 72, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceRaised }}>
    <Ionicons name="game-controller-outline" size={28} color={colors.accentText} />
    {!!uri && uri !== failed && <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="memory-disk" onError={() => setFailed(uri)} />}
  </View>;
}
