import { Link, useRouter } from "expo-router";
import Head from "expo-router/head";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot, serverTimestamp, runTransaction } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { browseCatalog, catalogDetails, searchCatalog } from "@/lib/game-catalog";
import { isSexualContentGame, shouldFilterSexualContent } from "@/lib/content-filter";
import { useThemedAlert } from "@/lib/theme";
import { useTrendingGames } from "@/lib/use-trending-games";
import { randomizeGames, updateDiscoverySignals } from "@/lib/recommendations";

type Game = Awaited<ReturnType<typeof browseCatalog>>[number];
const AUTO_LOAD_BATCHES = 3;
const groups = ["Genres", "Platforms", "Tags", "Type"] as const;
type Group = typeof groups[number];
function labels(game: Game, group: Group) {
  switch (group) {
    case "Genres": return game.genres;
    case "Platforms": return game.platforms;
    case "Tags": return game.tags.filter(tag => ["Multiplayer","Singleplayer","Co-op","Open World","Survival","PvP","Split screen","Battle Royale"].includes(tag));
    case "Type": return [/^(DLC Addon|Expansion|Standalone Expansion)$/i.test(game.gameType) ? "DLC & expansions" : "Games"];
  }
}
const details = (game: Game) => ({ pathname: "/details" as const, params: {id: game.id} });

function Spotlight({games}: {games: Game[]}) {
  const [index, setIndex] = useState(0);
  const game = games[index % games.length];
  useEffect(() => {
    if (games.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!document.hidden && !document.querySelector(".spot:hover, .spot:focus-within")) {
        setIndex(i => i + 1);
      }
    }, 7000);
    return () => clearInterval(timer);
  }, [games.length]);
  const [art, setArt] = useState({id:"", url:""});
  useEffect(() => {
    let active = true;
    void catalogDetails(game.id).then(data => {
      if (active && data.screenshots.length && !isSexualContentGame(data))
        setArt({id:game.id, url:data.screenshots[0].image});
    }).catch(() => {});
    return () => { active = false; };
  }, [game.id]);
  return <section className="spot" aria-label="Featured games">
    <img alt="" className="scene" src={art.id === game.id ? art.url : game.thumbnail}/>
    <div className="spot-copy">
      <strong>{game.trendSource === "twitch" ? "TRENDING ON TWITCH" : "IN THE SPOTLIGHT"}</strong>
      <h2>{game.title}</h2>
      <p>{[game.releaseDate?.slice(0,4), ...game.genres.slice(0,3)].filter(Boolean).join("  ·  ")}</p>
      <Link className="primary" href={details(game)}>Explore game <Ionicons name="arrow-forward" color="currentColor" size={16}/></Link>
    </div>
    <div className="slides">
      {games.map((g,i) => <button key={g.id} title={g.title} aria-label={g.title} aria-pressed={game.id === g.id} onClick={() => setIndex(i)}>
        <img alt="" src={g.thumbnail}/>
      </button>)}
    </div>
  </section>;
}

export default function Store() {
  const router = useRouter();
  const alert = useThemedAlert();
  const [uid,setUid] = useState("");
  const [profile,setProfile] = useState<any>({});
  const [prefs,setPrefs] = useState<any>({});
  const [games,setGames] = useState<Game[]>([]);
  const [matches,setMatches] = useState<Game[]>([]);
  const [query,setQuery] = useState("");
  const [filters,setFilters] = useState<[Group,string][]>([]);
  const [expanded,setExpanded] = useState(false);
  const [page,setPage] = useState(1);
  const [more,setMore] = useState(true);
  const [busy,setBusy] = useState(true);
  const [searching,setSearching] = useState(false);
  const [error,setError] = useState(false);
  const [searchFailed,setSearchFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  const viewport = useRef<HTMLElement>(null);
  const endOfGrid = useRef<HTMLDivElement>(null);

  const term = query.trim().toLowerCase();
  const remote = term.length >= 3;
  const canLoad = !remote && more && !busy && !error;
  const autoLoad = canLoad && !term && !filters.length && page <= AUTO_LOAD_BATCHES;
  useEffect(() => {
    const root = viewport.current;
    const target = endOfGrid.current;
    if (!autoLoad || !root || !target || typeof IntersectionObserver === "undefined") return;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!active || !entry.isIntersecting) return;
      active = false;
      observer.disconnect();
      setBusy(true);
      setPage(page + 1);
    }, { root, rootMargin: "0px 0px 220px 0px" });
    observer.observe(target);
    return () => { active = false; observer.disconnect(); };
  }, [autoLoad,page]);
  useEffect(() => onAuthStateChanged(auth,user => {
    setUid(user?.uid || "");
    setProfile({});
    setPrefs({});
  }),[]);
  useEffect(() => {
    if (!uid) return;
    const a = onSnapshot(doc(db,"users",uid), s => setProfile(s.data() || {}), () => setProfile({}));
    const b = onSnapshot(doc(db,"users",uid,"preferences","data"), s => setPrefs(s.data() || {}), () => setPrefs({}));
    return () => {a(); b();};
  },[uid]);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError(false);
    if (page === 1) {
      try {
        const cached = JSON.parse(localStorage.getItem("gp.catalog") || "[]");
        if (Array.isArray(cached)) setGames(cached);
      } catch {}
    }
    void browseCatalog(page).then(rows => {
      if (!active) return;
      let discovery = {recentIds:[],genreExposure:{}};
      try { discovery = JSON.parse(localStorage.getItem("gp.discovery") || "null") || discovery; } catch {}
      const batch = randomizeGames(rows, [], discovery);
      setMore(rows.length === 24);
      setGames(prev => [...new Map((page === 1 ? batch : prev.concat(batch)).map(g => [g.id,g])).values()]);
      try {
        if (page === 1) localStorage.setItem("gp.catalog",JSON.stringify(batch));
        localStorage.setItem("gp.discovery", JSON.stringify(updateDiscoverySignals(discovery,batch.slice(0,12))));
      } catch {}
    }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  },[page,retry]);
  const [searchRetry,setSearchRetry] = useState(0);
  useEffect(() => {
    setSearchFailed(false);
    setMatches([]);
    setSearching(remote);
    if (!remote) return;
    let active = true;
    const timer = setTimeout(() => {
      void searchCatalog(term).then(rows => {
        if (active) setMatches(rows.sort((a,b) => Number(b.title.toLowerCase() === term) - Number(a.title.toLowerCase() === term)));
      }).catch(() => { if (active) setSearchFailed(true); }).finally(() => { if (active) setSearching(false); });
    },350);
    return () => {active = false; clearTimeout(timer);};
  },[term,remote,searchRetry]);
  const hide = shouldFilterSexualContent(profile.dateOfBirth,prefs.sexualContentFilter);
  const source = useMemo(() => {
    const safe = (remote ? matches : games).filter(g => !hide || !isSexualContentGame(g));
    if (remote) return safe;
    const score = (g: Game) => g.genres.filter(name => prefs.categories?.includes(name.toLowerCase())).length;
    return safe.filter(g => g.title.toLowerCase().includes(term)).sort((a,b) => score(b)-score(a));
  },[games,matches,remote,term,hide,prefs]);
  const results = source.filter(g => filters.every(([group,name]) => labels(g,group).includes(name)));
  const trending = useTrendingGames(hide, prefs.categories);
  const featured = (trending.length ? trending : results.filter(g => g.thumbnail)).slice(0,5);
  const toggle = (group: Group,name: string) => setFilters(current => current.some(([k,n]) => k === group && name === n)
    ? current.filter(([k,n]) => k !== group || n !== name) : [...current,[group,name]]);
  const save = async (game: Game) => {
    if (!auth.currentUser) return router.push("/login");
    try {
      const ref = doc(db,"users",auth.currentUser.uid,"gameStatus",game.id);
      const added = await runTransaction(db,async tx => {
        if ((await tx.get(ref)).exists()) return false;
        tx.set(ref,{title:game.title,thumbnail:game.thumbnail,status:"To Play",updatedAt:serverTimestamp()});
        return true;
      });
      alert(added ? "Added to To Play" : "Already in your library",game.title);
    } catch {alert("Couldn’t save game","Check your connection and try again.");}
  };
  const failed = remote ? searchFailed : error;
  const loading = remote ? searching : busy;
  return <main className="store" ref={viewport}>
    <Head><title>Discover games | GamePal</title></Head>
    <div className="store-inner">
      <div className="toolbar">
        <h1>Discover games</h1>
        <label className="search">
          <Ionicons name="search" size={20} color="currentColor"/>
          <input type="search" aria-label="Search games" placeholder="Search games…" value={query} onChange={e => setQuery(e.target.value)}/>
        </label>
        <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}><Ionicons name="options-outline" size={19} color="currentColor"/>Filters {filters.length || ""}</button>
      </div>
      {expanded && <aside>
        <div className="line"><b>Match all selected filters</b><button onClick={() => setFilters([])}>Clear all</button></div>
        {groups.map(group => <div className="choices" key={group}>
          <b>{group}</b>
          {[...new Set([...source.flatMap(g => labels(g,group)),...filters.filter(([k]) => k === group).map(([,n]) => n)])].sort().map(name =>
            <button key={name} onClick={() => toggle(group,name)} aria-pressed={filters.some(([k,n]) => k === group && name === n)}>{name}</button>)}
        </div>)}
      </aside>}
      {!expanded && !!filters.length && <div className="choices">{filters.map(([group,name]) => <button key={group+name} onClick={() => toggle(group,name)}>{name} ×</button>)}</div>}
      {!term && !filters.length && !!featured.length && <Spotlight games={featured}/>}
      <div className="line">
        <h2>{term ? "Search results" : filters.length ? "Filtered games" : "Explore the catalog"}</h2>
        <span aria-live="polite">{loading ? "Loading…" : results.length + (results.length === 1 ? " game" : " games")}</span>
      </div>
      {!results.length && !loading && !failed && <p>No matches. {term && !remote ? "Enter at least three characters to search the full catalog." : "Try another title or fewer filters."}</p>}
      <div className="covers">
        {results.map(g => <article key={g.id}>
          <Link href={details(g)}>
            <div className="poster">{g.thumbnail ? <img alt="" loading="lazy" src={g.thumbnail}/> : <Ionicons name="game-controller-outline" size={48} color="currentColor"/>}</div>
            <b title={g.title}>{g.title}</b>
            <small>{[g.genre,g.releaseDate?.slice(0,4)].filter(Boolean).join(" · ")}</small>
          </Link>
          <button aria-label={"Save "+g.title} title={uid ? "Add to To Play" : "Sign in to save"} onClick={() => void save(g)}><Ionicons name="bookmark-outline" size={18} color="currentColor"/></button>
        </article>)}
      </div>
      <div ref={endOfGrid} style={{minHeight:1, textAlign:"center", paddingTop:24}}>
        {failed && <div role="alert">Couldn’t load {remote ? "search results" : "games"}. <button onClick={() => remote ? setSearchRetry(n => n+1) : setRetry(n => n+1)}>Retry</button></div>}
        {!remote && busy && page > 1 && <span role="status">Loading more games…</span>}
        {canLoad && (!autoLoad || typeof IntersectionObserver === "undefined") &&
          <button className="more" onClick={() => { setBusy(true); setPage(page + 1); }}>Load more games</button>}
      </div>
    </div>
  </main>;
}
