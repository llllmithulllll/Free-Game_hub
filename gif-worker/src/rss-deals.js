const FEED = "https://isthereanydeal.com/feeds/IN/INR/deals.rss";

function label(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}

export async function rssDeals(page, ctx) {
  const cache = caches.default;
  const cached = await cache.match(FEED);
  let rows;
  if (cached) {
    rows = await cached.json();
  } else {
    const feed = await fetch(FEED, { signal: AbortSignal.timeout(8000) });
    if (!feed.ok) throw new Error("India RSS feed unavailable");
    rows = [];
    const seen = new Set();
    for (const [item] of (await feed.text()).matchAll(/<item\b[^>]*>[\s\S]*?<\/item>/gi)) {
      const title = label(item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "");
      if (!title) continue;
      for (const line of item.split(/<br\s*\/?\s*>/i)) {
        const offer = line.match(/<b>₹([\d,.]+)<\/b>\s*\(<i>-(\d+)%<\/i>\)\s*(?:with\s+([^<>]+?)\s+)?on\s+<a\s+href="(https:\/\/itad\.link\/[^"]+)"[^>]*>([^<]+)<\/a>/i);
        if (!offer || !Number(offer[2]) || seen.has(offer[4])) continue;
        seen.add(offer[4]);
        rows.push({ title, price: Number(offer[1].replace(/,/g, "")), savings: Number(offer[2]), currency: "INR", regularPrice: null, url: offer[4], store: label(offer[5]), voucher: offer[3] && label(offer[3]) });
      }
    }
    if (!rows.length) throw new Error("India RSS contained no readable offers");
    ctx.waitUntil(cache.put(FEED, Response.json(rows, { headers: { "Cache-Control": "public,max-age=300" } })));
  }
  return rows.slice(page * 30, (page + 1) * 30);
}
