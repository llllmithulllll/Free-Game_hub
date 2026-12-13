import { Link, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { auth } from "@/lib/firebase";
import { useAlerts } from "./Alerts";

export default function SiteHeader() {
  const path = usePathname();
  useEffect(() => {
    const label = path === "/" ? "Discover games" : path === "/free_now" ? "Giveaways" :
      path.slice(1).replace(/-/g," ").replace(/^./,s => s.toUpperCase());
    document.title = label + " | GamePal";
  },[path]);
  const { openAlerts, settings } = useAlerts();
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => onAuthStateChanged(auth, user => setSignedIn(!!user)), []);
  const alerts = settings.deals || settings.friendRequests || settings.giveawayAlerts;
  return <header className="site-head">
    <div className="site-bar">
      <Link href="/" className="brand" aria-label="GamePal home">
        <Image source={require("@/assets/gamepal/logo-pack/png/gamepal-icon-color-transparent-1024.png")} style={{width:45,height:45}} />
        GamePal
      </Link>
      <nav aria-label="Main">
        {([["/", "Discover"], ["/free_now", "Giveaways"], ["/deals", "Deals"], ["/my-games", "Library"], ["/friends", "Friends"]] as const)
          .slice(0, signedIn ? 5 : 3).map(([href,label]) =>
            <Link key={href} href={href} className={path === href ? "current" : ""}>{label}</Link>)}
      </nav>
      <Link href="/appearance" className="appearance" aria-label="Appearance"><Ionicons name="contrast-outline" size={21} color="currentColor"/></Link>
      <button aria-label="Browser notifications" title="Browser notifications" onClick={openAlerts}>
        <Ionicons name={alerts ? "notifications" : "notifications-outline"} size={21} color="currentColor"/>
      </button>
      <Link href={signedIn ? "/profile" : path === "/login" ? "/signup" : "/login"} className="primary">
        {signedIn ? "Profile" : path === "/login" ? "Sign up" : "Sign in"}
      </Link>
    </div>
  </header>;
}
