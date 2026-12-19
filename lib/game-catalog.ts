import { HttpJsonError, requestJson } from "./http-json";

import { catalogBaseUrl as gameServiceBaseUrl } from "./worker-urls";
export { gameServiceBaseUrl };
const endpoint = gameServiceBaseUrl + "/catalog";

type Named = { name: string };
type Game = {
  trendSource?: "twitch";
  id: number; name: string; url: string; cover?: { image_id: string }; genres?: Named[];
  themes?: Named[]; game_modes?: Named[]; platforms?: Named[]; alternative_names?: Named[];
  player_perspectives?: Named[]; first_release_date?: number; game_type?: { type: string };
  involved_companies?: { company?: Named; developer?: boolean; publisher?: boolean }[];
  age_ratings?: { rating_category?: { rating: string }; rating_content_descriptions?: { description: string }[] }[];
  screenshots?: { image_id: string }[]; websites?: { url: string }[]; summary?: string; rating?: number;
};

const labels: Record<string,string> = {
  "Role-playing (RPG)": "RPG", Simulator: "Simulation", Sport: "Sports",
  "PC (Microsoft Windows)": "PC", "Xbox Series X|S": "Xbox Series S/X",
  "Single player": "Singleplayer", "Co-operative": "Co-op", "Open world": "Open World",
};
const names = (items: Named[] = []) => items.map(item => labels[item.name] || item.name);
const image = (id: string, size: string) => `https://images.igdb.com/igdb/image/upload/t_${size}/${id}.jpg`;

async function fetchRows(url: string) {
  let rows: Game[];
  try {
    rows = await requestJson<Game[]>(url, 15000);
  } catch (error) {
    if (error instanceof HttpJsonError && [502, 503].includes(error.status || 0)) {
      throw new Error("Game catalog is unavailable. Check the IGDB Worker setup.");
    }
    throw error;
  }
  if (!Array.isArray(rows)) throw new Error("Invalid IGDB response");
  return rows;
}

// Only public IGDB responses belong here. Callers get fresh mapped arrays.
const cache = new Map<string, { rows: Game[]; expires: number }>();
const pending = new Map<string, Promise<Game[]>>();

async function games(params: Record<string,string>) {
  const url = endpoint + "?" + new URLSearchParams(params);
  const cached = cache.get(url);
  let rows: Game[];
  if (cached && cached.expires > Date.now()) {
    rows = cached.rows;
  } else {
    let request = pending.get(url);
    if (!request) {
      const ttlMinutes = params.id ? 1440 : params.trending ? 15 : params.q ? 5 : 30;
      request = fetchRows(url).then(result => {
        cache.delete(url);
        if (cache.size >= 32) cache.delete(cache.keys().next().value!);
        cache.set(url, { rows: result, expires: Date.now() + ttlMinutes * 60000 });
        return result;
      }).finally(() => pending.delete(url));
      pending.set(url, request);
    }
    rows = await request;
  }
  return rows.map(g => {
    const genres = names(g.genres);
    const modes = names(g.game_modes);
    const developers = (g.involved_companies || []).filter(item => item.developer && item.company?.name).map(item => item.company!.name);
    const publishers = (g.involved_companies || []).filter(item => item.publisher && item.company?.name).map(item => item.company!.name);
    const tags = [...names(g.themes), ...names(g.game_modes), ...(g.age_ratings || []).flatMap(r =>
      [r.rating_category?.rating || "", ...(r.rating_content_descriptions || []).map(d => d.description)])];
    if (tags.includes("Action") && !genres.includes("Action")) genres.push("Action");
    return {
      id: "igdb-" + g.id, title:g.name, genres, genre:genres[0] || "Game", tags,
      ...(g.trendSource === "twitch" ? {trendSource: g.trendSource} : {}),
      platforms:names(g.platforms), modes, perspectives:names(g.player_perspectives),
      developers, publishers, gameType:g.game_type?.type || "Game",
      releaseDate:typeof g.first_release_date === "number" ? new Date(g.first_release_date * 1000).toISOString().slice(0, 10) : null,
      thumbnail:g.cover ? image(g.cover.image_id,"cover_big") : "",
      website:g.url, steamUrl:g.websites?.find(site => /^https:\/\/store\.steampowered\.com\/app\/\d+(?:\/|$)/i.test(site.url))?.url, description:g.summary || "", rating:g.rating,
      screenshots:(g.screenshots || []).map(s => ({image:image(s.image_id,"screenshot_big")})),
      aliases:names(g.alternative_names),
    };
  });
}

export const browseCatalog = (page: number) => games({page:String(page)});
export const trendingCatalog = () => games({trending:"1"});
export const searchCatalog = (q: string) => games({q:removePlatformSuffix(q).trim()});
export async function catalogDetails(id: string) {
  if (!/^igdb-[1-9]\d*$/.test(id)) throw new Error("Open this older game from My Games to match its title.");
  const [game] = await games({id:id.slice(5)});
  if (!game) throw new Error("This title is unavailable on IGDB.");
  return game;
}

export function removePlatformSuffix(name: string): string {
  return name.replace(/\s*[([](?:PC|Windows|Steam|Epic Games(?: Store)?|GOG(?:\.com)?|PlayStation(?:\s*[345])?|PS[345]|Xbox(?:\s*(?:One|Series\s*[XS|/]+))?|Nintendo Switch|Switch)[\])]\s*$/i, "")
    .replace(/\s*[-–—|]\s*(?:PC|Windows|Steam|Epic Games(?: Store)?|GOG(?:\.com)?)\s*$/i, "");
}

const normalize = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
export async function findCatalogGameByTitle(title: string) {
  const lookupTitle = removePlatformSuffix(removePlatformSuffix(title).replace(/\s+giveaway$/i, "").trim()).trim();
  const target = normalize(lookupTitle);
  if (!target) return null;
  const matches = (await searchCatalog(lookupTitle)).filter(game =>
    [game.title,...game.aliases].some(name => normalize(name) === target));
  return matches.length === 1 ? matches[0] : null;
}
