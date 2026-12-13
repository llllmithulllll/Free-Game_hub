import { auth } from "@/lib/firebase";

const AVATAR_API_URL = (
  process.env.EXPO_PUBLIC_AVATAR_API_URL ||
  "https://gamepal-gif-search.thakurmithlesh988.workers.dev"
).replace(/\/$/, "");
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export type PickedAvatarFile = {
  uri: string;
  width?: number;
  height?: number;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  file?: Blob | null;
};

export type UploadedAvatar = { key: string; url: string };

async function authHeaders(contentType?: string) {
  if (!AVATAR_API_URL) throw new Error("Avatar upload service URL is not configured.");
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in to upload a profile picture.");
  const token = await user.getIdToken();
  return {
    url: AVATAR_API_URL,
    headers: {
      authorization: `Bearer ${token}`,
      ...(contentType ? { "content-type": contentType } : {}),
    },
  };
}

function inferImageMime(file: PickedAvatarFile, blob: Blob) {
  const provided = file.mimeType || blob.type;
  if (provided && ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(provided.toLowerCase())) return provided.toLowerCase();
  const extension = `${file.fileName || file.uri}`.toLowerCase().split("?")[0].split(".").pop();
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (extension === "gif") return "image/gif";
  throw new Error("Choose a JPEG, PNG, WebP, or GIF file.");
}

export async function uploadProfileAvatar(file: PickedAvatarFile, onProgress?: (percent: number) => void): Promise<UploadedAvatar> {
  let blob: Blob = file.file ?? await fetch(file.uri).then((result) => {
    if (!result.ok) throw new Error("Could not read the selected file.");
    return result.blob();
  });
  const mimeType = inferImageMime(file, blob);
  // Keep animated formats intact. Resize still photos to avatar resolution.
  if (["image/jpeg", "image/png"].includes(mimeType) && file.width && file.height &&
      (Math.max(file.width, file.height) > 640 || blob.size > 512 * 1024)) {
    const { manipulateAsync, SaveFormat } = await import("expo-image-manipulator");
    const actions = Math.max(file.width, file.height) > 640
      ? [{ resize: file.width >= file.height ? { width: 640 } : { height: 640 } }]
      : [];
    const optimized = await manipulateAsync(file.uri, actions, {
      compress: 0.8,
      format: mimeType === "image/png" ? SaveFormat.PNG : SaveFormat.JPEG,
    });
    const smaller = await fetch(optimized.uri).then(response => response.blob());
    if (smaller.size > 0 && smaller.size < blob.size) blob = smaller;
  }
  if (!blob.size || blob.size > MAX_AVATAR_BYTES) throw new Error("Choose an image or GIF smaller than 5 MB.");
  const { url, headers } = await authHeaders(mimeType);
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${url}/upload`);
    request.timeout = 45000;
    Object.entries(headers).forEach(([key, value]) => request.setRequestHeader(key, value));
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress?.(Math.round(event.loaded / event.total * 100));
    };
    request.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    request.ontimeout = () => reject(new Error("Upload timed out. Try a smaller image or a faster connection."));
    request.onload = () => {
      let payload;
      try { payload = JSON.parse(request.responseText); }
      catch { reject(new Error("The upload service returned an invalid response.")); return; }
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(payload.error || `Upload failed (${request.status}).`));
      } else if (typeof payload.key !== "string" || typeof payload.url !== "string") {
        reject(new Error("The upload service did not return a picture."));
      } else resolve(payload);
    };
    request.send(blob);
  });
}

export async function deleteProfileAvatar(key: string): Promise<void> {
  if (!key) return;
  const { url, headers } = await authHeaders("application/json");
  const result = await fetch(`${url}/delete`, { method: "POST", headers, body: JSON.stringify({ key }) });
  if (!result.ok) throw new Error(`Could not delete avatar (${result.status}).`);
}
