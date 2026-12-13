import { isSexualContentGame } from "./content-filter";
import { Platform } from "react-native";
import { requestJson } from "./http-json";
import { gameServiceBaseUrl } from "./game-catalog";

export type GameDeal = {
  title: string;
  thumbnail?: string;
  store: string;
  price: number;
  regularPrice: number | null;
  voucher?: string;
  savings: number;
  currency: string;
  url: string;
};

export function isWebGameDeal(row: GameDeal) {
  return !isSexualContentGame(row) && !/\b(?:soundtracks?|ost|adult|xxx)\b|\b18\+/i.test(row.title);
}

type RawDeal = {
  title: string; thumb?: string; storeID: string; steamAppID?: string;
  salePrice: string; normalPrice: string; savings: string; dealID: string;
};

const base = "https://www.cheapshark.com/api/1.0";
const headers = Platform.OS === "web" ? undefined : { "User-Agent": "GamePal/1.0 (https://github.com/llllmithulllll/Free-Game_hub)" };
let storeNames: Record<string, string> | null = null;

/** Regional prices supplied by IsThereAnyDeal through the Worker. */
export async function getIndiaDeals(page = 0): Promise<GameDeal[]> {
  const rows = await requestJson<GameDeal[]>(`${gameServiceBaseUrl}/deals-india?page=${page}`, 12000);
  if (!Array.isArray(rows)) throw new Error("India deals service returned invalid data.");
  return rows.filter(row => typeof row.title === "string" && typeof row.store === "string" &&
    typeof row.currency === "string" && Number.isFinite(row.price) && (row.regularPrice === null || Number.isFinite(row.regularPrice)) &&
    typeof row.url === "string" && /^https:\/\//.test(row.url)).map(row => ({ ...row, title: row.title.replace(/&#0*39;/g, "'") }));
}

function normalize(name: string) {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export async function getGameDeals(options: { title?: string; search?: string; steamAppID?: string; page?: number } = {}): Promise<GameDeal[]> {
  const { title, search, steamAppID, page = 0 } = options;
  const params = new URLSearchParams({ onSale: "1", pageSize: "30", pageNumber: String(page), sortBy: "DealRating" });
  if (steamAppID) params.set("steamAppID", steamAppID);
  else if (title || search) params.set("title", title || search || "");
  const [rows, stores] = await Promise.all([
    requestJson<RawDeal[]>(`${base}/deals?${params}`, 12000, headers),
    storeNames ? Promise.resolve(null) : requestJson<{ storeID: string; storeName: string }[]>(`${base}/stores`, 12000, headers),
  ]);
  if (stores) storeNames = Object.fromEntries(stores.map(store => [store.storeID, store.storeName]));
  if (!Array.isArray(rows)) throw new Error("Deals service returned an invalid response.");
  return rows.filter(row => steamAppID ? row.steamAppID === steamAppID : title ? normalize(row.title) === normalize(title) : true)
    .map(row => ({
      title: row.title,
      thumbnail: row.thumb,
      store: storeNames?.[row.storeID] || "Store",
      price: Number(row.salePrice),
      regularPrice: Number(row.normalPrice),
      savings: Math.round(Number(row.savings)),
      currency: "USD" as const,
      url: `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(row.dealID)}`,
    }))
    .filter(row => Number.isFinite(row.price) && (row.regularPrice === null || Number.isFinite(row.regularPrice)) && row.price < row.regularPrice);
}


