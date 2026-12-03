import { doc, getDoc } from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "@/lib/firebase";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type SignedInDestination = "/(tabs)" | "/preferences" | "complete-profile";

const skippedProfileKey = (uid: string) => `@gamepal_skipped_profile_setup_${uid}`;

export async function hasSkippedProfileSetup(uid: string): Promise<boolean> {
  return (await AsyncStorage.getItem(skippedProfileKey(uid))) === "1";
}

export async function markProfileSetupSkipped(uid: string): Promise<void> {
  await AsyncStorage.setItem(skippedProfileKey(uid), "1");
}

export async function getSignedInDestination(user: User): Promise<SignedInDestination> {
  const [profile, preferences] = await Promise.all([
    getDoc(doc(db, "users", user.uid)),
    getDoc(doc(db, "users", user.uid, "preferences", "data")),
  ]);
  const data = profile.exists() ? profile.data() : {};
  if ((!data.username || !data.dateOfBirth) && !(await hasSkippedProfileSetup(user.uid))) return "complete-profile";
  if (!preferences.exists()) return "/preferences";
  return "/(tabs)";
}
