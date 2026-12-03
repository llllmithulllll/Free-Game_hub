import { auth, db } from "@/lib/firebase";
import { createThemedStyles, themeColors, useAppTheme, useThemedAlert } from "@/lib/theme";
import { useRouter } from "expo-router";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";

const CATEGORIES = ["Action", "Shooter", "MMORPG", "Racing", "Sports", "Strategy"];

export default function Preferences() {
  useAppTheme();
  const showAlert = useThemedAlert();
  const router = useRouter();
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadPrefs = async () => {
      const user = auth.currentUser;
      if (!user) {
        router.replace("/login");
        return;
      }
      try {
        const snap = await getDoc(doc(db, "users", user.uid, "preferences", "data"));
        if (snap.exists()) setSelectedCats(snap.data().categories || []);
      } catch (error) {
        console.warn("Could not load game preferences:", error);
        showAlert("Could not load preferences", "Check your connection and Firestore rules. You can still choose your genres and try saving again.");
      }
    };
    loadPrefs();
  }, [router, showAlert]);

  const toggleCat = (cat: string) => {
    const lower = cat.toLowerCase();
    setSelectedCats(prev => 
      prev.includes(lower) ? prev.filter(c => c !== lower) : [...prev, lower]
    );
  };

  const handleSave = async (categories = selectedCats, skipRest = false) => {
    const user = auth.currentUser;
    if (!user) {
      router.replace("/login");
      return;
    }
    try {
      setSaving(true);
      // ✅ Saves to cloud database
      await setDoc(doc(db, "users", user.uid, "preferences", "data"), {
        categories,
        sexualContentFilter: true,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      
      router.replace(skipRest ? "/(tabs)" : "/pc-compatibility?onboarding=1");
    } catch (error: any) {
      console.error("Preference save failed:", error);
      const message = error?.code === "permission-denied"
        ? "Firestore rejected this save. Publish the corrected firestore.rules file in Firebase Console, then try again."
        : error?.message || "Check your connection and try again.";
      showAlert("Could not save preferences", message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, Platform.OS !== "web" && { justifyContent: "flex-start", paddingTop: 28 }]}>
      {Platform.OS !== "web" && <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 35 }}>
        <Text style={{ color: themeColors.accentText, fontSize: 12, fontWeight: "900", letterSpacing: 1 }}>GAMEPAL · SETUP</Text>
        <Pressable onPress={() => void handleSave([], true)} disabled={saving} accessibilityRole="button" accessibilityLabel="Skip game preferences for now" style={{ padding: 9 }}><Text style={{ color: themeColors.textSecondary, fontWeight: "800" }}>Skip for now →</Text></Pressable>
      </View>}
      <Text style={[styles.title, Platform.OS !== "web" && { textAlign: "left", fontSize: 28, marginBottom: 8 }]}>What do you like to play?</Text>
      {Platform.OS !== "web" && <Text style={{ color: themeColors.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 28 }}>Choose a few genres to shape your game feed. You can change these later.</Text>}
      <View style={styles.grid}>
        {CATEGORIES.map(cat => (
          <Pressable 
            key={cat} 
            style={[styles.chip, selectedCats.includes(cat.toLowerCase()) && styles.activeChip, Platform.OS !== "web" && { borderRadius: 16, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: selectedCats.includes(cat.toLowerCase()) ? themeColors.accentSurface : themeColors.surface, borderColor: selectedCats.includes(cat.toLowerCase()) ? themeColors.accentBorder : themeColors.border }]}
            onPress={() => toggleCat(cat)}
          >
            <Text style={[styles.chipText, Platform.OS !== "web" && { color: selectedCats.includes(cat.toLowerCase()) ? themeColors.accentText : themeColors.text }]}>{cat}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable style={[styles.btn, Platform.OS !== "web" && { backgroundColor: themeColors.accent, borderRadius: 16, marginTop: 34 }]} onPress={() => void handleSave()} disabled={saving}>
        {saving ? <ActivityIndicator color={themeColors.onAccent} /> : <Text style={[styles.btnText, Platform.OS !== "web" && { color: themeColors.onAccent }]}>Continue</Text>}
      </Pressable>
    </View>
  );
}

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: "#121212", padding: 20, justifyContent: "center" },
  title: { color: "#fff", fontSize: 22, fontWeight: "bold", marginBottom: 20, textAlign: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" },
  chip: { padding: 12, borderRadius: 20, borderWidth: 1, borderColor: "#333" },
  activeChip: { backgroundColor: "#f5c518", borderColor: "#f5c518" },
  chipText: { color: "#fff", fontWeight: "bold" },
  btn: { backgroundColor: "#f5c518", padding: 15, borderRadius: 10, marginTop: 30 },
  btnText: { textAlign: "center", fontWeight: "bold", color: "#000" }
});""
