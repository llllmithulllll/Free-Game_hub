import * as TaskManager from "expo-task-manager";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { auth } from "./firebase";
import { dismissPingNotifications, finishIncomingPing, pingReplies, SavedPingReplyError } from "./pings";

const TASK = "gamepal-ping-actions";
export const PING_CATEGORY = "gamepal-ping-replies";
const pending = new Map<string, Promise<void>>();

export async function handlePingAction(response: Notifications.NotificationResponse) {
  if (!response.actionIdentifier.startsWith("ping-reply-")) return false;
  const index = Number(response.actionIdentifier.slice("ping-reply-".length));
  const content = response.notification.request.content;
  const raw = content as typeof content & { dataString?: string };
  const data = content.data?.sender ? content.data : JSON.parse(raw.dataString || "{}");
  if (!Number.isInteger(index) || index < 0 || index >= pingReplies.length ||
      typeof data.sender !== "string" || typeof data.recipient !== "string" ||
      typeof data.pingStamp !== "string") return true;
  const sender = data.sender;
  const stamp = data.pingStamp;
  const key = sender + ":" + stamp;
  if (pending.has(key)) {
    await pending.get(key);
    return true;
  }
  const work = (async () => {
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user || user.uid !== data.recipient) return;
      await finishIncomingPing(user.uid, sender, stamp, index);
    } catch (error) {
      if (!(error instanceof SavedPingReplyError)) throw error;
    } finally {
      await dismissPingNotifications(sender, stamp, response.notification.request.identifier);
    }
  })();
  pending.set(key, work);
  try { await work; } finally { pending.delete(key); }
  return true;
}

if (Platform.OS !== "web" && !TaskManager.isTaskDefined(TASK)) {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK, async ({ data, error }) => {
    if (error || !data || !("actionIdentifier" in data)) return;
    try { await handlePingAction(data); }
    catch {
      await Notifications.scheduleNotificationAsync({
        content: { title: "Reply could not be sent", body: "Open GamePal to retry your reply.", data: { url: "/(tabs)/friends" } },
        trigger: null,
      });
    }
  });
}

export async function registerPingActions() {
  if (Platform.OS === "web") return;
  await Notifications.setNotificationCategoryAsync(PING_CATEGORY, pingReplies.map((buttonTitle,index) => ({
    identifier: "ping-reply-" + index,
    buttonTitle,
    options: { opensAppToForeground: Platform.OS === "ios", isAuthenticationRequired: false },
  })));
  if (!await TaskManager.isTaskRegisteredAsync(TASK)) await Notifications.registerTaskAsync(TASK);
}
