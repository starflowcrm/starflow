import { getImpersonation, pushApi } from "@/lib/api";

export type PushState =
  | "unsupported"   // this browser cannot do push at all
  | "needs-install" // iPhone and iPad: only the app on the home screen can
  | "blocked"       // notifications were refused in the browser settings
  | "off"
  | "on";

const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** What this device can do, and whether it is subscribed for the signed-in user. */
export async function pushState(): Promise<{ state: PushState; showPreview: boolean }> {
  const none = (state: PushState) => ({ state, showPreview: false });
  if (typeof window === "undefined") return none("unsupported");
  if (isIos() && !isInstalled()) return none("needs-install");
  if (!("PushManager" in window) || typeof Notification === "undefined") return none("unsupported");
  const reg = await registration();
  if (!reg) return none("unsupported");
  if (Notification.permission === "denied") return none("blocked");
  const sub = await reg.pushManager.getSubscription();
  if (!sub || Notification.permission !== "granted") return none("off");
  try {
    const mine = await pushApi.status(sub.endpoint);
    return mine.subscribed ? { state: "on", showPreview: mine.show_preview } : none("off");
  } catch {
    return none("off");
  }
}

/** Call from a tap only: this is where the browser asks for permission. */
export async function enablePush(showPreview: boolean): Promise<void> {
  if (getImpersonation()) throw new Error("Push cannot be turned on while viewing as someone else");
  const reg = await registration();
  if (!reg) throw new Error("This browser cannot receive push notifications");
  const { enabled, public_key } = await pushApi.key();
  if (!enabled) throw new Error("Push is not set up on the server yet");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked for Starflow in this device's settings");
  const old = await reg.pushManager.getSubscription();
  const sub = old ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(public_key) }));
  await pushApi.subscribe(sub.toJSON(), showPreview);
}

export async function setPushPreview(showPreview: boolean): Promise<void> {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) throw new Error("Push is not on for this device");
  await pushApi.preview(sub.endpoint, showPreview);
}

/** Also used at sign out, so the next person on this device gets nothing of ours. */
export async function disablePush(): Promise<void> {
  try {
    const sub = await (await registration())?.pushManager.getSubscription();
    if (!sub) return;
    await pushApi.unsubscribe(sub.endpoint).catch(() => {});
    await sub.unsubscribe();
  } catch { /* nothing to turn off */ }
}

export function setAppBadge(count: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (count > 0) nav.setAppBadge?.(count)?.catch(() => {});
    else nav.clearAppBadge?.()?.catch(() => {});
  } catch { /* not supported here */ }
}
