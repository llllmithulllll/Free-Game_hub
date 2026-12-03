const PAGE_SIZE = 30;

export async function indiaDeals(url, env, ctx, json, origin) {
  if (!env.ITAD_API_KEY) return json({ error: "India deals are not configured." }, 503, origin);
  const page = Number(url.searchParams.get("page") || 0);
  if (!Number.isInteger(page) || page < 0 || page > 100) return json({ error: "Invalid page." }, 400, origin);

  const cacheKey = new Request(`${url.origin}/deals-india?page=${page}`);
  try {
    const cached = await caches.default.match(cacheKey);
    if (cached) return json(await cached.json(), 200, origin);
    const upstream = new URL("https://api.isthereanydeal.com/deals/v2");
    upstream.search = new URLSearchParams({ country: "IN", offset: String(page * PAGE_SIZE), limit: String(PAGE_SIZE), mature: "false", sort: "-cut" }).toString();
    const response = await fetch(upstream, {
      headers: { "ITAD-API-Key": env.ITAD_API_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return json({ error: `India deals provider returned ${response.status}.` }, response.status === 429 ? 429 : 502, origin);
    const data = await response.json();
    if (!Array.isArray(data?.list)) return json({ error: "India deals provider returned invalid data." }, 502, origin);
    const rows = data.list.filter((item) => !item.mature && item.deal && /^https:\/\//.test(item.deal.url || "") &&
      Number.isFinite(item.deal.price?.amount) && Number.isFinite(item.deal.regular?.amount))
      .map((item) => ({
        title: item.title,
        thumbnail: item.assets?.banner300 || item.assets?.boxart || null,
        store: item.deal.shop?.name || "Store",
        price: item.deal.price.amount,
        regularPrice: item.deal.regular.amount,
        savings: item.deal.cut || 0,
        currency: item.deal.price.currency,
        url: item.deal.url,
      }));
    ctx.waitUntil(caches.default.put(cacheKey, Response.json(rows, { headers: { "Cache-Control": "public,max-age=300" } })));
    return json(rows, 200, origin);
  } catch (error) {
    console.error("India deals request failed", error);
    return json({ error: "India deals are temporarily unavailable." }, 503, origin);
  }
}
