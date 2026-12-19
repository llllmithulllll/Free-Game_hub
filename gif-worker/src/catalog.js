let token;
let pendingToken;

async function accessToken(env) {
  if (token && Date.now() < token.until) return token.value;
  if (!pendingToken) pendingToken = (async () => {
    const response = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: env.IGDB_CLIENT_ID, client_secret: env.IGDB_CLIENT_SECRET,
        grant_type: "client_credentials",
      }),
    });
    if (!response.ok) throw new Error(`Twitch authentication failed (${response.status})`);
    const data = await response.json();
    token = { value: data.access_token, until: Date.now() + (data.expires_in - 120) * 1000 };
    return token.value;
  })().finally(() => { pendingToken = undefined; });
  return pendingToken;
}

const fields = "name,url,cover.image_id,genres.name,themes.name,platforms.name,game_modes.name,player_perspectives.name,first_release_date,game_type.type,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,age_ratings.rating_content_descriptions.description,age_ratings.rating_category.rating,alternative_names.name";
const types = 'game_type.type = ("Main Game","DLC Addon","Expansion","Standalone Expansion","Episode","Season","Remake","Remaster","Expanded Game","Port","Bundle")';

async function twitchTop(headers) {
  try {
    const response = await fetch("https://api.twitch.tv/helix/games/top?first=100", {
      headers, signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return [];
    const { data } = await response.json();
    // Skip unlinked categories and preserve Twitch's viewer ordering.
    return [...new Set(data.map(item => item.igdb_id)
      .filter(id => /^[1-9][0-9]{0,9}$/.test(id)).map(Number))].slice(0, 80);
  } catch {
    return [];
  }
}

export async function catalog(url, env, ctx, json, origin) {
  const id = url.searchParams.get("id");
  const q = url.searchParams.get("q")?.trim();
  const trending = !id && !q && url.searchParams.get("trending") === "1";
  const page = Number(url.searchParams.get("page") || 1);
  if ((id !== null && !/^[1-9][0-9]{0,9}$/.test(id)) || (q !== undefined && (!q || q.length > 160)) ||
      !Number.isInteger(page) || page < 1 || page > 10000) return json({error:"Invalid catalog request"},400,origin);
  if (!env.IGDB_CLIENT_ID || !env.IGDB_CLIENT_SECRET) return json({error:"IGDB credentials missing"},503,origin);
  const key = new Request(url.origin + "/catalog?" + new URLSearchParams(id ? {id} : q ? {q} : trending ? {trending:"1"} : {page:String(page)}));
  let stage = "cache lookup";
  try {
    const cached = await caches.default.match(key);
    if (cached) return json(await cached.json(),200,origin);
    let trendingIds = [];
    let live = false;
    if (trending) {
      stage = "Twitch authentication";
      trendingIds = await twitchTop({"Client-ID": env.IGDB_CLIENT_ID, Authorization: "Bearer " + await accessToken(env)});
      live = trendingIds.length > 0;
    }
    if (trending && !live) {
      stage = "IGDB trending request";
      const access = await accessToken(env);
      const popular = await fetch("https://api.igdb.com/v4/popularity_primitives", {
        method: "POST", headers: {"Client-ID": env.IGDB_CLIENT_ID, Authorization: "Bearer " + access},
        body: "fields game_id,value,popularity_type; where popularity_type = 1; sort value desc; limit 80;",
      });
      if (!popular.ok) return json({error:`IGDB trending request failed (${popular.status})`}, popular.status === 429 ? 429 : 502, origin);
      trendingIds = (await popular.json()).map((item) => item.game_id).filter((value) => Number.isInteger(value) && value > 0);
      if (!trendingIds.length) return json([], 200, origin);
    }
    const query = id ? `fields ${fields},summary,screenshots.image_id,rating,websites.url; where id = ${id} & ${types}; limit 1;`
      : q ? `search ${JSON.stringify(q)}; fields ${fields}; where ${types} & (game_status = null | game_status.status != "Rumored"); limit 40;`
      : trending ? `fields ${fields}; where id = (${trendingIds.join(",")}) & ${types} & cover != null & (game_status = null | game_status.status != "Rumored"); limit 80;`
      : `fields ${fields}; where ${types} & (game_status = null | game_status.status != "Rumored") & cover != null & total_rating_count != null; sort total_rating_count desc; limit 24; offset ${(page-1)*24};`;
    stage = "Twitch authentication";
    const access = await accessToken(env);
    stage = "IGDB request";
    const response = await fetch("https://api.igdb.com/v4/games", {
      method:"POST", headers:{"Client-ID":env.IGDB_CLIENT_ID,Authorization:"Bearer " + access}, body:query,
    });
    if (!response.ok) {
      if (response.status === 401) token = undefined;
      return json({error:`IGDB request failed (${response.status})`},response.status === 429 ? 429 : 502,origin);
    }
    stage = "IGDB response";
    const games = await response.json();
    if (trending) {
      const rank = new Map(trendingIds.map((value, index) => [value, index]));
      games.sort((left, right) => (rank.get(left.id) ?? 999) - (rank.get(right.id) ?? 999));
      if (live) games.forEach(game => { game.trendSource = "twitch"; });
    }
    stage = "cache write";
    const ttl = trending && (!live || !games.length) ? 120 : 900;
    ctx.waitUntil(caches.default.put(key, Response.json(games,{headers:{"Cache-Control":"public,max-age=" + ttl}})));
    return json(games,200,origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Catalog temporarily unavailable";
    console.error(`Catalog ${stage} failed`, error);
    const safeMessage = /^Twitch authentication failed \(\d{3}\)$/.test(message) ? message : `Catalog ${stage} unavailable`;
    return json({error:safeMessage},503,origin);
  }
}
