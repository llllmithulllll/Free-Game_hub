import SiteHeader from "@/components/SiteHeader";
import { AlertsProvider } from "@/components/Alerts";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PingWheelProvider } from "@/components/PingWheel";
import { handlePingAction, registerPingActions } from "@/lib/ping-actions";
import { PingNotice } from "@/components/FriendPing";
import { auth, db } from "@/lib/firebase";
import { ThemeProvider, useAppTheme } from "@/lib/theme";
import GamePalLoader from "../components/GamePalLoader";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

const AUTH_CHECK_TIMEOUT_MS = 12_000;
const AUTH_BOOTSTRAP_TIMEOUT_MS = 15_000;

function withTimeout<T>(promise: Promise<T>, timeoutMs = AUTH_CHECK_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Account setup check timed out")), timeoutMs);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();
  const root = segments[0];
  const route = segments[1];
  const isAuthenticatedAppRoute =
    root === "(tabs)" ||
    ["preferences", "appearance", "pc-compatibility", "details", "edit-profile", "friend-profile", "my-games"].includes(root ?? "");

  useEffect(() => {
    // Expo Notifications exposes these response APIs on native platforms only.
    // Skip the listener setup on web, where notification navigation is not wired.
    if (Platform.OS === "web") return;

    const openNotificationRoute = (notification: Notifications.Notification) => {
      const url = notification.request.content.data?.url;
      switch (url) {
        case "/friends":
        case "/(tabs)/friends":
          router.push("/(tabs)/friends");
          break;
        case "/free_now":
        case "/(tabs)/free_now":
          router.push("/(tabs)/free_now");
          break;
        case "/deals":
        case "/(tabs)/deals":
          router.push("/(tabs)/deals");
          break;
      }
    };
    void registerPingActions().catch(error => console.warn("Ping action registration failed", error));
    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse?.notification) {
      void handlePingAction(lastResponse).then(handled => {
        if (!handled) openNotificationRoute(lastResponse.notification);
        void Notifications.clearLastNotificationResponseAsync();
      }).catch(() => openNotificationRoute(lastResponse.notification));
    }
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      void handlePingAction(response).then(handled => {
        if (!handled) openNotificationRoute(response.notification);
      }).catch(() => openNotificationRoute(response.notification));
    });
    return () => subscription.remove();
  }, [router]);
  const isPublicWebRoute =
    Platform.OS === "web" &&
    ((root === "(tabs)" && (!route || ["index", "free_now", "deals"].includes(route))) ||
      root === "details" || root === "appearance");

  // Public discovery routes render during web static generation. Private
  // routes and native screens still wait for Firebase's auth state.
  const [loading, setLoading] = useState(!isPublicWebRoute);
  const [isAuthReady, setIsAuthReady] = useState(isPublicWebRoute);

  // Tracks which signed-in user we've already fetched preferences for, so we
  // don't re-hit Firestore on every route change.
  const lastCheckedUid = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let authResolved = false;

    // If Firebase Auth never resolves (for example, persisted auth storage is
    // unavailable on a device), show the sign-in screen instead of leaving
    // the native splash loader up indefinitely. A late auth response can
    // still route the user to their account.
    const bootstrapTimeout = setTimeout(() => {
      if (!active || authResolved) return;
      setLoading(false);
      setIsAuthReady(true);
      if (root !== "login" && root !== "signup" && !isPublicWebRoute) {
        router.replace("/login");
      }
    }, AUTH_BOOTSTRAP_TIMEOUT_MS);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      authResolved = true;
      clearTimeout(bootstrapTimeout);
      if (!active) return;

      if (!user) {
        lastCheckedUid.current = null;
        // Allow visitors to browse games, details, and giveaways on the web.
        // Account features remain behind the existing login gate.
        if (
          !isPublicWebRoute &&
          root !== "login" &&
          root !== "signup"
        ) {
          router.replace("/login");
        }
        setLoading(false);
        setIsAuthReady(true);
        return;
      }

      // Firebase briefly signs a newly-created account in before signup
      // sends verification and signs it back out. Keep signup on its own
      // screen during that transient auth event; onboarding starts after a
      // verified user explicitly logs in.
      if (root === "signup") {
        setLoading(false);
        setIsAuthReady(true);
        return;
      }

      // Already validated this user this session — just make sure we're not
      // stuck on a loading screen, without re-reading Firestore.
      if (lastCheckedUid.current === user.uid) {
        setLoading(false);
        setIsAuthReady(true);
        return;
      }

      // Google accounts may be created without an in-app username or date of
      // birth. Offer profile setup first, while allowing a saved safe-default
      // preference document to record that the user chose to skip it.
      try {
        const setupKey = "@gamepal:setup:" + user.uid;
        if (loading && isAuthenticatedAppRoute && Platform.OS !== "web") {
          const checkedAt = Number(await AsyncStorage.getItem(setupKey).catch(() => null));
          if (!active || auth.currentUser?.uid !== user.uid) return;
          // Returning users can see cached games while setup is revalidated.
          if (Date.now() - checkedAt < 86400000) {
            setLoading(false);
            setIsAuthReady(true);
          }
        }
        const prefRef = doc(db, "users", user.uid, "preferences", "data");
        let prefSnap;
        try {
          prefSnap = await withTimeout(getDoc(prefRef));
        } catch (readError: any) {
          // Right after sign-in, Firestore's very first request can
          // occasionally fire before the fresh ID token is fully attached,
          // causing a transient "permission-denied" even with correct
          // rules. Force a token refresh and retry once before giving up.
          if (readError?.code === "permission-denied") {
            await user.getIdToken(true);
            prefSnap = await withTimeout(getDoc(prefRef));
          } else {
            throw readError;
          }
        }
        if (!active) return;
        const profile = prefSnap.exists() ? null :
          (await withTimeout(getDoc(doc(db, "users", user.uid)))).data();
        if (!active || auth.currentUser?.uid !== user.uid) return;
        lastCheckedUid.current = user.uid;

        if (Platform.OS !== "web") {
          const saveCheck = prefSnap.exists()
            ? AsyncStorage.setItem(setupKey, String(Date.now()))
            : AsyncStorage.removeItem(setupKey);
          void saveCheck.catch(() => {});
        }
        if (!prefSnap.exists() && (!profile?.username || !profile.dateOfBirth) && root !== "edit-profile") {
          router.replace({ pathname: "/edit-profile", params: { completeProfile: "1" } });
          return;
        }

        if (!prefSnap.exists()) {
          // If no prefs, force them to the preferences screen
          if (root !== "preferences" && root !== "edit-profile") {
            router.replace("/preferences");
          }
        } else {
          if (!isAuthenticatedAppRoute) {
            // If prefs and profile setup exist and user is on an auth screen, move to tabs.
            router.replace("/(tabs)");
          }
        }
      } catch (error) {
        if (!active) return;
        console.error("Layout Pref Check Error:", error);
        // Do not trap a returning user behind the startup animation when
        // Firestore is slow or temporarily unavailable. Their signed-in app
        // remains usable, and the route-specific screens can retry their reads.
        lastCheckedUid.current = user.uid;
        if (!isAuthenticatedAppRoute) router.replace("/(tabs)");
      } finally {
        if (active) {
          setLoading(false);
          setIsAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      clearTimeout(bootstrapTimeout);
      unsubscribe();
    };
  }, [isPublicWebRoute, isAuthenticatedAppRoute, root, router]);

  if (loading || !isAuthReady) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="light" />
        <GamePalLoader size={170} label="Getting GamePal ready" variant="startup" />
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AlertsProvider><PingWheelProvider><SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style={colors.statusBar} />
        {Platform.OS === "web" && <SiteHeader />}
        <Stack screenOptions={{
          headerShown: false,
          animation: Platform.OS === "web" ? "none" : "slide_from_right",
          animationDuration: 220,
          contentStyle: { backgroundColor: colors.background },
        }} />
        <PingNotice />
      </SafeAreaView></PingWheelProvider></AlertsProvider>
    </GestureHandlerRootView>
  );
}
