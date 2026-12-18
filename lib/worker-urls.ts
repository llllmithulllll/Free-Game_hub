const legacyOrigin = "https://gamepal-gif-search.thakurmithlesh988.workers.dev";
const productionOrigin = "https://gamepal-gif-search.mithlabs.workers.dev";

function workerBaseUrl(configured?: string) {
  const base = configured?.replace(/\/+$/, "");
  return !base || base === legacyOrigin ? productionOrigin : base;
}

export const catalogBaseUrl = workerBaseUrl(process.env.EXPO_PUBLIC_CATALOG_API_URL);
export const avatarBaseUrl = workerBaseUrl(process.env.EXPO_PUBLIC_AVATAR_API_URL);

export function currentAvatarUrl(uri: string) {
  return uri.startsWith(legacyOrigin + "/avatar/") ? avatarBaseUrl + uri.slice(legacyOrigin.length) : uri;
}
