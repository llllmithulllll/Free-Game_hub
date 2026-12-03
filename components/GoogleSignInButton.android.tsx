import { auth } from "@/lib/firebase";
import { createThemedStyles } from "@/lib/theme";
import {
  GoogleOneTapSignIn,
  isErrorWithCode,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
  statusCodes,
} from "react-native-nitro-google-signin";
import { GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

if (WEB_CLIENT_ID) {
  // Native Credential Manager returns a Google ID token for Firebase Auth.
  // The Web client is the server client ID; Android is identified by package + SHA-1.
  GoogleOneTapSignIn.configure({ webClientId: WEB_CLIENT_ID, offlineAccess: false });
}

type Props = {
  disabled?: boolean;
  onSuccess: () => void | Promise<void>;
  onError: (message: string) => void;
};

export default function GoogleSignInButton({ disabled = false, onSuccess, onError }: Props) {
  const [loading, setLoading] = useState(false);

  const startSignIn = async () => {
    if (!WEB_CLIENT_ID) {
      onError("Google sign-in needs EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in your local .env.");
      return;
    }

    setLoading(true);
    try {
      await GoogleOneTapSignIn.checkPlayServices();
      let result = await GoogleOneTapSignIn.signIn();
      if (isNoSavedCredentialFoundResponse(result)) {
        result = await GoogleOneTapSignIn.createAccount();
      }
      if (isNoSavedCredentialFoundResponse(result)) {
        result = await GoogleOneTapSignIn.presentExplicitSignIn();
      }
      if (result.type === "cancelled") return;
      if (!isSuccessResponse(result)) {
        throw new Error("Google could not complete account selection. Please try again.");
      }

      const idToken = result.data.idToken;
      if (!idToken) {
        throw new Error("Google returned no ID token. Check the Web OAuth client ID configuration.");
      }

      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      await onSuccess();
    } catch (error: unknown) {
      if (isErrorWithCode(error)) {
        if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          onError("Google Play services is unavailable or needs an update on this device.");
          return;
        }
        if (error.code === statusCodes.DEVELOPER_ERROR) {
          onError("Google sign-in setup mismatch. Confirm the Android package name, signing SHA-1, and Web client ID.");
          return;
        }
      }
      onError(error instanceof Error ? error.message : "Could not sign in with Google.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={startSignIn}
      disabled={disabled || loading}
      style={[styles.button, { backgroundColor: "#FFFFFF", borderColor: "#DADCE0", opacity: disabled || loading ? 0.65 : 1 }]}
    >
      {loading ? <ActivityIndicator color="#4285F4" /> : <View style={styles.googleMark}><Text style={styles.googleG}>G</Text></View>}
      <Text style={[styles.buttonText, { color: "#202124" }]}>{loading ? "Connecting to Google…" : "Continue with Google"}</Text>
      <View style={{ width: 20 }} />
    </Pressable>
  );
}

const styles = createThemedStyles({
  button: { minHeight: 50, width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, backgroundColor: "#fff", borderWidth: 1, borderRadius: 10, marginTop: 12 },
  googleMark: { width: 20, alignItems: "center" },
  googleG: { color: "#4285F4", fontSize: 19, fontWeight: "900" },
  buttonText: { color: "#202124", fontSize: 14, fontWeight: "700" },
});
