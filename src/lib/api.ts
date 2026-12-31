import { emptyCache, forgetAfterSave, forgetAnswer, isMoney, keepAnswer, peekAnswer, startAnswer } from "./cache";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface AuthData {
  token: string;
  role: string;
  name: string;
  agency_id: number;
  user_id: number;
}

// Admin "view as agency" lives in sessionStorage, so it only affects the tab it
// was opened in and never replaces the agency's own login in localStorage.
const IMPERSONATION_KEY = "starflow_impersonation";
const IMPERSONATION_HANDOFF_KEY = "starflow_impersonation_handoff";
const IMPERSONATION_HASH = "#view-as";

function parseAuth(raw: string | null): AuthData | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getImpersonation(): AuthData | null {
  if (typeof window === "undefined") return null;
  if (window.location.hash === IMPERSONATION_HASH) {
    const handoff = localStorage.getItem(IMPERSONATION_HANDOFF_KEY);
    if (handoff) {
      localStorage.removeItem(IMPERSONATION_HANDOFF_KEY);
      sessionStorage.setItem(IMPERSONATION_KEY, handoff);
    }
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }
  return parseAuth(sessionStorage.getItem(IMPERSONATION_KEY));
}

export function openImpersonation(data: AuthData): boolean {
  localStorage.setItem(IMPERSONATION_HANDOFF_KEY, JSON.stringify(data));
  const opened = window.open(`/inbox${IMPERSONATION_HASH}`, "_blank");
  if (!opened) localStorage.removeItem(IMPERSONATION_HANDOFF_KEY);
  return !!opened;
}

export function endImpersonation() {
  sessionStorage.removeItem(IMPERSONATION_KEY);
  emptyCache();
  emptyThumbs();
}

function getToken(): string | null {
  return getAuthData()?.token ?? null;
}

export function getAuthData(): AuthData | null {
  if (typeof window === "undefined") return null;
  return getImpersonation() ?? parseAuth(localStorage.getItem("starflow_auth"));
}

export function setAuthData(data: AuthData) {
  endImpersonation();
  localStorage.setItem("starflow_token", data.token);
  localStorage.setItem("starflow_auth", JSON.stringify(data));
  emptyCache();
  emptyThumbs();
}

export function clearAuth() {
  emptyCache();
  emptyThumbs();
  if (getImpersonation()) {
    endImpersonation();
    return;
  }
  localStorage.removeItem("starflow_token");
  localStorage.removeItem("starflow_auth");
}

/** Who the kept pages belong to: one signed-in user in one agency. Null when signed out. */
function cacheOwner(): string | null {
  const auth = getAuthData();
  return auth?.token ? `${auth.role}:${auth.user_id}:${auth.agency_id}` : null;
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

async function readError(res: Response): Promise<string> {
  const body = await res.json().catch(() => ({}));
  if (typeof body.detail === "string") return body.detail;
  // FastAPI validation errors come back as a list
  if (Array.isArray(body.detail) && body.detail[0]?.msg) return body.detail[0].msg;
  return `Request failed: ${res.status}`;
}

// Left for the sign in page, so it can say why the user landed there
export const SIGNED_OUT_KEY = "starflow_signed_out";

/** The sign-in is no longer valid: back to the sign in page, which says so. */
export function leaveSignedOut() {
  const target = getImpersonation() ? "/admin/agencies" : "/login";
  if (target === "/login") {
    try { sessionStorage.setItem(SIGNED_OUT_KEY, "1"); } catch { /* no storage here: the page still opens */ }
  }
  clearAuth();
  window.location.href = target;
}

function handleExpiredSession(): never {
  leaveSignedOut();
  throw new Error("Your session has expired. Please sign in again.");
}

/** One ordinary request, to see if the sign-in still holds. A refusal sends the user to sign in. */
export const checkSignIn = (): Promise<unknown> => request("/accounts/");

async function send(path: string, options: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
}

async function request(path: string, options: RequestInit = {}) {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await send(path, { ...options, headers });

  // A 401 from login or signup means wrong details, not an expired session
  if (res.status === 401 && !path.startsWith("/auth/")) handleExpiredSession();
  if (!res.ok) throw new Error(await readError(res));
  // A save can make what the pages last showed wrong, so those copies go
  if ((options.method ?? "GET").toUpperCase() !== "GET") forgetAfterSave(path);
  return res.json();
}

async function requestForm(path: string, formData: FormData) {
  const token = getToken();
  const res = await send(path, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (res.status === 401) handleExpiredSession();
  if (!res.ok) throw new Error(await readError(res));
  forgetAfterSave(path);
  return res.json();
}

/**
 * A read whose answer is kept, so the page can show it at once on the next
 * visit while this runs again behind it. Kept per signed-in user and agency,
 * in memory only (lib/cache.ts).
 */
async function read(path: string, ask = path) {
  const who = cacheOwner();
  const ticket = startAnswer(who, path);
  try {
    const data = await request(ask);
    keepAnswer(who, ticket, path, data);
    return data;
  } catch (err) {
    // Money is never left showing from an old copy once the fresh one failed
    if (isMoney(path)) forgetAnswer(path);
    throw err;
  }
}

/** What this sign-in was last shown for a kept read, or undefined on a first visit. */
function last<T>(path: string): T | undefined {
  return peekAnswer<T>(cacheOwner(), path);
}

/** `api.list()` asks the server; `api.list.last()` is what it answered last time. */
function kept<T = Awaited<ReturnType<typeof request>>>(path: string) {
  return Object.assign((): Promise<T> => read(path), { last: () => last<T>(path) });
}

/** The same for a read that takes arguments: each set of arguments has its own kept copy. */
function keptBy<A extends unknown[], T = Awaited<ReturnType<typeof request>>>(path: (...args: A) => string) {
  return Object.assign((...args: A): Promise<T> => read(path(...args)), { last: (...args: A) => last<T>(path(...args)) });
}

/** A kept read with a "read again" switch: `api.x(true)` makes the server ask Telegram again. */
function keptFresh<T>(path: string) {
  return Object.assign((fresh = false): Promise<T> => read(path, fresh ? `${path}?fresh=1` : path), { last: () => last<T>(path) });
}

// Auth
export const authApi = {
  signup: (data: { name: string; email: string; password: string; kind?: string; accept_terms?: boolean }) =>
    request("/auth/signup", { method: "POST", body: JSON.stringify(data) }),
  login: (data: { email: string; password: string }) =>
    request("/auth/login", { method: "POST", body: JSON.stringify(data) }),
};

// Home: the owner's first page, everything in one answer
export type HomePeriod = "today" | "week" | "month";
export interface HomePage {
  money: { key: HomePeriod; days: number; label: string; stars: number; usd: number; prev: number; sales: number }[];
  accounts: { id: number; name: string; username?: string | null; connected: boolean; connecting: boolean; unread: number; unanswered: number; earned: Record<HomePeriod, number> }[];
  attention: { unanswered: number; unread: number; down: { id: number; name: string }[]; bots: { id: number; name: string; problem: string }[] };
  usd_per_star: number;
  timezone: string;
}
export const homeApi = { get: kept<HomePage>("/home") };

// Accounts
export const accountsApi = {
  list: kept("/accounts/"),
  startAuth: (phone: string) =>
    request("/accounts/start-auth", {
      method: "POST",
      body: JSON.stringify({ phone }),
    }),
  verifyCode: (auth_token: string, phone: string, code: string) =>
    request("/accounts/verify-code", {
      method: "POST",
      body: JSON.stringify({ auth_token, phone, code }),
    }),
  verifyPassword: (auth_token: string, password: string) =>
    request("/accounts/verify-password", {
      method: "POST",
      body: JSON.stringify({ auth_token, password }),
    }),
  delete: (id: number) => request(`/accounts/${id}`, { method: "DELETE" }),
  // QR Code auth
  startQrAuth: () =>
    request("/accounts/start-qr-auth", { method: "POST" }),
  qrStatus: (auth_token: string) =>
    request(`/accounts/qr-status/${auth_token}`),
  syncHistory: (id: number) =>
    request(`/accounts/${id}/sync`, { method: "POST" }),
  rename: (id: number, display_name: string) =>
    request(`/accounts/${id}/rename`, {
      method: "PATCH",
      body: JSON.stringify({ display_name }),
    }),
  submitQrPassword: (auth_token: string, password: string) =>
    request("/accounts/qr-password", {
      method: "POST",
      body: JSON.stringify({ auth_token, password }),
    }),
  // Proxy
  updateProxy: (
    id: number,
    data: {
      proxy_host: string | null;
      proxy_port: number | null;
      proxy_username: string | null;
      proxy_password: string | null;
    }
  ) =>
    request(`/accounts/${id}/proxy`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
};

// Chatters
export const chattersApi = {
  list: kept("/chatters/"),
  create: (data: { name: string; email: string; password: string }) =>
    request("/chatters/", { method: "POST", body: JSON.stringify(data) }),
  assign: (chatterId: number, accountIds: number[]) =>
    request(`/chatters/${chatterId}/assign`, {
      method: "POST",
      body: JSON.stringify({ account_ids: accountIds }),
    }),
  update: (id: number, data: { name?: string; email?: string; password?: string; is_active?: boolean }) =>
    request(`/chatters/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  delete: (id: number) => request(`/chatters/${id}`, { method: "DELETE" }),
};

// Conversations
export const conversationsApi = {
  list: () => request("/conversations/"),
  getMessages: (id: number, beforeId?: number, limit = 50) =>
    request(`/conversations/${id}/messages?limit=${limit}${beforeId ? `&before_id=${beforeId}` : ""}`),
  // Clears the unread badge in Starflow only; Telegram is not told
  markRead: (id: number) => request(`/conversations/${id}/read`, { method: "POST" }),
  search: (q: string) => request(`/conversations/search?q=${encodeURIComponent(q)}`),
  profile: (id: number) => request(`/conversations/${id}/profile`),
  update: (id: number, data: { status?: string; nickname?: string; notes?: string; tags?: string[] }) =>
    request(`/conversations/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  assign: (id: number, chatterId: number | null) =>
    request(`/conversations/${id}/assign`, {
      method: "POST",
      body: JSON.stringify({ chatter_id: chatterId }),
    }),
};

// Messages
export const messagesApi = {
  send: (conversationId: number, text: string, replyToMessageId?: number | null) =>
    request("/messages/send", {
      method: "POST",
      body: JSON.stringify({ conversation_id: conversationId, text, reply_to_message_id: replyToMessageId ?? null }),
    }),
  sendMedia: (conversationId: number, file: File, caption: string) => {
    const form = new FormData();
    form.append("conversation_id", String(conversationId));
    form.append("caption", caption);
    form.append("file", file);
    return requestForm("/messages/send-media", form);
  },
  /** A free photo or video straight from the vault, with the words as its caption. */
  sendVaultMedia: (conversationId: number, vaultItemId: number, caption: string) => {
    const form = new FormData();
    form.append("conversation_id", String(conversationId));
    form.append("caption", caption);
    form.append("vault_item_id", String(vaultItemId));
    return requestForm("/messages/send-media", form);
  },
  /** The stored file of a message as a local object URL. The caller revokes it (MessageMedia keeps a capped cache). */
  mediaUrl: async (messageId: number): Promise<string> => {
    const token = getToken();
    const res = await send(`/messages/${messageId}/media`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error("This file is no longer available");
    return URL.createObjectURL(await res.blob());
  },
  sendPaidMediaForm: (formData: FormData) =>
    requestForm("/messages/send-paid-media-form", formData),
  /** Ask the fan for Stars with no media attached. */
  /** style is how the request looks to the fan: line, image, card, menu (uses amounts), unlock or invoice. */
  sendTipRequest: (conversationId: number, starCount: number, note: string, pin = false,
    look: { style?: string; amounts?: number[]; card?: string; template?: string } = {}) =>
    request("/messages/send-tip-request", {
      method: "POST",
      body: JSON.stringify({ conversation_id: conversationId, star_count: starCount, note, pin, ...look }),
    }),
  /** Pin a tip request at the top of the chat (the fan sees it too), or take it down. */
  pinTip: (messageId: number) => request(`/messages/${messageId}/pin`, { method: "POST" }),
  unpinTip: (messageId: number) => request(`/messages/${messageId}/unpin`, { method: "POST" }),
  pinnedTip: (conversationId: number) => request(`/messages/pinned-tip/${conversationId}`),
};

/** One tip look: how a tip request appears to the fan. Built-in ones have builtin true, your own have an id. */
export interface TipTemplate {
  key: string; id?: number; name: string; style: "line" | "image" | "menu" | "unlock" | "invoice"; look: string; base?: string;
  note: string; emoji: string; stars: number; amounts: number[]; tap: string; card: string; thanks: string;
  builtin: boolean; account_id: number | null; card_image?: string | null; thanks_image?: string | null; needs: string[];
}
export interface TipLookAccount { id: number; name: string; own: string | null; default: string; bot: boolean; connected: boolean; can_reply: boolean | null }
export interface TipLooks {
  templates: TipTemplate[]; agency_default: string; locked: boolean; can_edit: boolean; accounts: TipLookAccount[];
  account_id?: number; default?: string; can_switch?: boolean;
}
export interface TipTemplateInput { name: string; base: string; note: string; tap: string; emoji: string; stars: number; amounts: number[]; account_id: number | null }

// Tip looks: the template gallery, the defaults and your own templates
export const tipTemplatesApi = {
  list: Object.assign(
    (conversationId?: number): Promise<TipLooks> =>
      conversationId ? request(`/tip-templates?conversation_id=${conversationId}`) : read("/tip-templates"),
    { last: () => last<TipLooks>("/tip-templates") }
  ),
  setDefaults: (data: { agency_default?: string; locked?: boolean; account_id?: number; account_default?: string }) =>
    request("/tip-templates/defaults", { method: "PUT", body: JSON.stringify(data) }),
  create: (data: TipTemplateInput): Promise<TipTemplate> => request("/tip-templates", { method: "POST", body: JSON.stringify(data) }),
  update: (id: number, data: TipTemplateInput): Promise<TipTemplate> =>
    request(`/tip-templates/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  remove: (id: number) => request(`/tip-templates/${id}`, { method: "DELETE" }),
  uploadImage: (id: number, which: "card" | "thanks", file: File) => {
    const form = new FormData();
    form.append("file", file);
    return requestForm(`/tip-templates/${id}/image/${which}`, form);
  },
  removeImage: (id: number, which: "card" | "thanks") => request(`/tip-templates/${id}/image/${which}`, { method: "DELETE" }),
  /** An uploaded picture as a local object URL. The caller revokes it. */
  imageUrl: async (path: string): Promise<string> => {
    const token = getToken();
    const res = await send(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error("This picture is no longer available");
    return URL.createObjectURL(await res.blob());
  },
};

// Saved replies
export interface SavedReply {
  id: number;
  folder: string;
  shortcut: string;
  text: string;
}

export const savedRepliesApi = {
  list: (): Promise<SavedReply[]> => request("/saved-replies/"),
  create: (data: Omit<SavedReply, "id">) =>
    request("/saved-replies/", { method: "POST", body: JSON.stringify(data) }),
  update: (id: number, data: Omit<SavedReply, "id">) =>
    request(`/saved-replies/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  delete: (id: number) => request(`/saved-replies/${id}`, { method: "DELETE" }),
};

// Scripts: premade messages, sequences with paths, A/B versions and FAQ answers
export interface ScriptAttach { type: "locked" | "tip" | "media"; ask: boolean; stars: number | null; vault_item_id?: number; name?: string; media_type?: string; template?: string | null }
export interface ScriptVariant { id?: number; label?: string; text: string; attach?: ScriptAttach | null; status?: "active" | "winner" | "retired" }
export interface ScriptStep { id?: number; key?: string; parent?: string | null; parent_id?: number | null; branch: string; title: string; note: string; variants: ScriptVariant[] }
export interface Script {
  id: number; kind: "message" | "sequence" | "faq"; name: string; shortcut: string; folder: string; tags: string[];
  account_id: number | null; question: string; keywords: string; archived: boolean; version: number; starter: boolean;
  updated_by: string | null; updated_at: string | null; favorite: boolean; last_used_at: string | null; steps: ScriptStep[];
}
export interface ScriptPersona { account_id: number; tone: string; emojis: string; never_say: string; notes: string }
export interface ScriptLibrary {
  can_edit: boolean; scripts: Script[]; accounts: { id: number; name: string }[]; personas: ScriptPersona[];
  branches: Record<string, string>; variables: { key: string; label: string }[]; team?: { id: number; name: string; can_edit: boolean }[];
}
export interface ScriptRender {
  script_id: number; step_id: number; variant_id: number; label: string; branch: string; title: string; note: string;
  text: string; attach: ScriptAttach | null; warnings: { kind: string; text: string }[];
}
export interface ScriptRun {
  id: number; script_id: number; script_name: string; status: "active" | "paused"; step: number | null; of: number | null;
  next: { step_id: number; title: string; note: string; branch: string; preview: string; attach: ScriptAttach | null } | null;
  choose: { options: { branch: string; label: string; step_id: number; title: string }[]; payment: string | null; suggested: string | null } | null;
}
export interface ScriptNumbers { sends: number; replies: number; reply_rate: number | null; median_reply_seconds: number | null; paid: number; unlock_rate: number | null; stars: number; stars_per_send: number | null }
export interface FaqGroup { question: string; asked: number; fans: number; other_wordings: string[]; answers: { text: string; times: number; message_id: number }[]; have_faq: number | null }
export type ScriptBody = Pick<Script, "kind" | "name" | "shortcut" | "folder" | "tags" | "account_id" | "question" | "keywords"> & { steps: ScriptStep[] };

const post = (path: string, body: unknown = {}) => request(path, { method: "POST", body: JSON.stringify(body) });
export const scriptsApi = {
  library: kept<ScriptLibrary>("/scripts/library"),
  create: (body: ScriptBody): Promise<Script> => post("/scripts", body),
  update: (id: number, body: ScriptBody): Promise<Script> => request(`/scripts/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  remove: (id: number) => request(`/scripts/${id}`, { method: "DELETE" }),
  duplicate: (id: number, accountId?: number | null): Promise<Script> =>
    post(`/scripts/${id}/duplicate`, accountId === undefined ? { same_scope: true } : { same_scope: false, account_id: accountId }),
  archive: (id: number, on: boolean) => post(`/scripts/${id}/archive`, { on }),
  favorite: (id: number, on: boolean) => post(`/scripts/${id}/favorite`, { on }),
  reorder: (ids: number[]) => post("/scripts/reorder", { ids }),
  versions: (id: number): Promise<{ current: number; versions: { version: number; saved_by: string | null; created_at: string | null; name: string; steps: number; preview: string }[] }> => request(`/scripts/${id}/versions`),
  restore: (id: number, version: number): Promise<Script> => post(`/scripts/${id}/versions/${version}/restore`),
  render: (conversationId: number, scriptId: number, stepId?: number | null): Promise<ScriptRender> =>
    post("/scripts/render", { conversation_id: conversationId, script_id: scriptId, step_id: stepId ?? null, hour: new Date().getHours() }),
  run: (conversationId: number): Promise<{ run: ScriptRun | null }> => request(`/scripts/runs?conversation_id=${conversationId}`),
  start: (conversationId: number, scriptId: number): Promise<{ run: ScriptRun | null }> => post("/scripts/runs", { conversation_id: conversationId, script_id: scriptId }),
  runAction: (runId: number, action: string, branch?: string): Promise<{ run: ScriptRun | null; status: string }> => post(`/scripts/runs/${runId}/action`, { action, branch }),
  recordSend: (body: { conversation_id: number; script_id: number; step_id: number; variant_id: number; run_id?: number | null; message_id?: number | null }): Promise<{ id: number; run: ScriptRun | null }> => post("/scripts/sends", body),
  stats: (id: number): Promise<{ total: ScriptNumbers; steps: Record<string, ScriptNumbers>; variants: Record<string, ScriptNumbers>; people: ({ name: string } & ScriptNumbers)[] }> => request(`/scripts/${id}/stats`),
  variantStatus: (variantId: number, status: "winner" | "retired" | "active"): Promise<Script> => post(`/scripts/variants/${variantId}/status`, { status }),
  faqMatch: (conversationId: number): Promise<{ match: { script_id: number; step_id: number; variant_id: number; question: string; text: string; message_id: number } | null }> =>
    request(`/scripts/faq/match?conversation_id=${conversationId}&hour=${new Date().getHours()}`),
  faqFromMessage: (messageId: number, question: string): Promise<Script> => post("/scripts/faq/from-message", { message_id: messageId, question }),
  faqFinder: (days = 90): Promise<{ looked_at: number; groups: FaqGroup[] }> => request(`/scripts/faq/finder?days=${days}`),
  savePersona: (accountId: number, body: Omit<ScriptPersona, "account_id">): Promise<ScriptPersona> => request(`/scripts/personas/${accountId}`, { method: "PUT", body: JSON.stringify(body) }),
  setPermission: (chatterId: number, on: boolean) => request(`/scripts/permissions/${chatterId}`, { method: "PUT", body: JSON.stringify({ on }) }),
  exportCsv: (): Promise<{ filename: string; csv: string; scripts: number }> => request("/scripts/export"),
  importText: (text: string, accountId: number | null): Promise<{ imported: number; skipped: { row: number; why: string }[] }> => post("/scripts/import", { text, account_id: accountId }),
};

// Vault
// Vault previews already fetched, so a list that is drawn again does not ask for
// them a second time. They belong to one sign-in, like the answers in cache.ts.
let thumbsOwner: string | null = null;
const thumbs = new Map<number, Promise<string>>();
const thumbUrls = new Map<number, string>();
function emptyThumbs() {
  thumbUrls.forEach((url) => URL.revokeObjectURL(url));
  thumbUrls.clear();
  thumbs.clear();
}
function thumbsFor(owner: string | null) {
  if (owner === thumbsOwner) return;
  thumbsOwner = owner;
  emptyThumbs();
}

export interface VaultChatItem { id: number; name: string; media_type: "photo" | "video"; file_id: string; default_star_price: number; account_id: number | null; folder_id: number | null; created_at: string | null; has_server_copy: boolean }
export interface VaultChatFolder { id: number; name: string; parent_id: number | null; sort_order: number; account_id: number | null }

export const vaultApi = {
  list: (accountId?: number) =>
    request(accountId ? `/vault/?account_id=${accountId}` : "/vault/"),
  /** What can be sent in one chat (the chat's own account's vault and items with no account), with
   *  a mark on each item this fan was already sent or already bought. One request for the whole list. */
  forChat: (conversationId: number): Promise<{ account_id: number; items: VaultChatItem[]; folders: VaultChatFolder[]; marks: Record<string, "sent" | "bought"> }> =>
    request(`/vault/for-chat/${conversationId}`),
  /** The item in full from the server's own copy, as a local object URL. The caller revokes it. */
  fileUrl: async (id: number): Promise<string> => {
    const token = getToken();
    const res = await send(`/vault/${id}/file`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error("Could not load this item in full");
    return URL.createObjectURL(await res.blob());
  },
  upload: (formData: FormData) => requestForm("/vault/", formData),
  delete: (id: number) =>
    request(`/vault/${id}`, { method: "DELETE" }),
  update: (id: number, data: { name?: string; default_star_price?: number }) =>
    request(`/vault/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  /** A small preview as a local object URL, fetched once per sign-in. Do not revoke it. */
  thumbUrl: (id: number): Promise<string> => {
    thumbsFor(cacheOwner());
    let made = thumbs.get(id);
    if (!made) {
      const mine = (async () => {
        const token = getToken();
        const res = await send(`/vault/${id}/thumb`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error("No preview yet");
        return URL.createObjectURL(await res.blob());
      })();
      made = mine;
      thumbs.set(id, mine);
      // Kept only if this is still the same sign-in when it arrives. One that failed is asked for again.
      mine.then(
        (url) => { if (thumbs.get(id) === mine) thumbUrls.set(id, url); },
        () => { if (thumbs.get(id) === mine) thumbs.delete(id); },
      );
    }
    return made;
  },
  /** The preview if it was fetched already, so a list drawn again shows it at once */
  thumbLast: (id: number): string | null => {
    thumbsFor(cacheOwner());
    return thumbUrls.get(id) ?? null;
  },
};

// Push notifications for this device
export const pushApi = {
  key: (): Promise<{ enabled: boolean; public_key: string }> => request("/push/key"),
  status: (endpoint: string): Promise<{ subscribed: boolean; show_preview: boolean }> =>
    request("/push/status", { method: "POST", body: JSON.stringify({ endpoint }) }),
  subscribe: (sub: PushSubscriptionJSON, show_preview: boolean) =>
    request("/push/subscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys, show_preview }),
    }),
  preview: (endpoint: string, show_preview: boolean) =>
    request("/push/preview", { method: "POST", body: JSON.stringify({ endpoint, show_preview }) }),
  unsubscribe: (endpoint: string) =>
    request("/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) }),
};

// Billing
export const billingApi = {
  status: kept("/billing/status"),
  createSubscription: () =>
    request("/billing/create-subscription", { method: "POST" }),
  topup: (amount: number) =>
    request("/billing/topup", {
      method: "POST",
      body: JSON.stringify({ amount }),
    }),
  portal: () => request("/billing/portal", { method: "POST" }),
  cancel: () => request("/billing/cancel", { method: "POST" }),
};

// Bot token (per-account)
export const botTokenApi = {
  get: (accountId?: number) =>
    request(accountId ? `/accounts/${accountId}/bot-token` : "/accounts/bot-token"),
  /** What is saved, without asking Telegram, so it answers at once. Kept for the next visit. */
  saved: Object.assign(
    (accountId: number) => read(`/accounts/${accountId}/bot-token?check=false`),
    { last: (accountId: number) => last<Awaited<ReturnType<typeof request>>>(`/accounts/${accountId}/bot-token?check=false`) }
  ),
  update: (data: { bot_token?: string; business_connection_id?: string }, accountId?: number) =>
    request(accountId ? `/accounts/${accountId}/bot-token` : "/accounts/bot-token", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
};

// Analytics, settings, onboarding, ledger, audit (stage 4)
const qs = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== "") q.set(k, String(v)); });
  const s = q.toString();
  return s ? `?${s}` : "";
};

/** Fetches a file with the login attached and hands it to the browser as a download. */
export async function downloadFile(path: string, filename: string, token = getToken()) {
  const res = await send(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error(await readError(res));
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const analyticsApi = {
  summary: (p: { days: number; bucket: string; account_id?: number }) => request(`/analytics/summary${qs(p)}`),
  chatters: (days: number) => request(`/analytics/chatters${qs({ days })}`),
  exportCsv: (kind: "series" | "accounts" | "chatters", days: number, bucket: string) =>
    downloadFile(`/analytics/export.csv${qs({ kind, days, bucket })}`, `starflow-${kind}-${days}d.csv`),
  meta: kept("/analytics/v2/meta"),
  section: keptBy<[string, AnalyticsQuery]>((key, q) => `/analytics/v2/${key}${qs({ ...q })}`),
  csv: (key: string, table: string, q: AnalyticsQuery) =>
    downloadFile(`/analytics/v2/${key}/${table}.csv${qs({ ...q })}`, `starflow-${key}-${table}.csv`),
  saveSettings: (data: { timezone?: string; account_id?: number; creator_split_pct?: number; clear_split?: boolean;
    chatters_see_all?: boolean; chatter_id?: number; team?: string }) =>
    request("/analytics/v2/settings", { method: "PUT", body: JSON.stringify(data) }),
  shares: () => request("/analytics/v2/shares"),
  makeShare: (data: { start: string; end: string; account_id?: number }) =>
    request("/analytics/v2/shares", { method: "POST", body: JSON.stringify(data) }),
  revokeShare: (id: number) => request(`/analytics/v2/shares/${id}`, { method: "DELETE" }),
  sharedReport: async (token: string) => {
    const res = await send(`/public/report/${encodeURIComponent(token)}`, {});
    if (!res.ok) throw new Error(await readError(res));
    return res.json();
  },
};

export interface AnalyticsQuery {
  days?: number; start?: string; end?: string; account_id?: number; chatter?: string;
  category_id?: number; place?: string; sale_type?: string; filter_id?: number; team?: string;
}

export const settingsApi = {
  profile: kept("/settings/profile"),
  updateProfile: (data: { name?: string; kind?: string }) =>
    request("/settings/profile", { method: "PATCH", body: JSON.stringify(data) }),
  changePassword: (current_password: string, new_password: string) =>
    request("/settings/password", { method: "POST", body: JSON.stringify({ current_password, new_password }) }),
  logoutEverywhere: () => request("/auth/logout-everywhere", { method: "POST" }),
  sendVerification: () => request("/auth/send-verification", { method: "POST" }),
  audit: () => request("/audit"),
  exportData: () => downloadFile("/agency/export", "starflow-data-export.json"),
  requestDeletion: (password: string) =>
    request("/agency/deletion-request", { method: "POST", body: JSON.stringify({ password }) }),
  cancelDeletion: () => request("/agency/deletion-request", { method: "DELETE" }),
};

export const recoveryApi = {
  forgot: (email: string) => request("/auth/forgot", { method: "POST", body: JSON.stringify({ email }) }),
  reset: (token: string, new_password: string) =>
    request("/auth/reset", { method: "POST", body: JSON.stringify({ token, new_password }) }),
  verifyEmail: (token: string) => request("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) }),
};

export const onboardingApi = { get: kept("/onboarding") };
export const ledgerApi = { get: (limit = 20, offset = 0) => request(`/billing/ledger${qs({ limit, offset })}`) };

// Inbox list: categories, filters, pins. Organizing only, nothing here sends a message.
export interface InboxCondition { field: string; op: string; value: unknown }
export interface InboxCategory { id: number; name: string; color: string; icon: string }
export interface InboxFilter extends InboxCategory {
  shared: boolean;
  match: "all" | "any";
  conditions: InboxCondition[];
  sort: string | null;
  smart: boolean;
  mine: boolean;
  can_edit: boolean;
}
export interface FanFieldDef { id: number; name: string; kind: "text" | "date" | "number" }
export interface TeamMember { role: "agency" | "chatter"; id: number; name: string; account_ids: number[] | null }
export interface ThreadNote {
  id: number; kind: "note" | "handoff"; text: string; mentions: { role: string; id: number; name: string }[];
  author_role: string; author_id: number; author_name: string; created_at: string | null;
}
export interface SpendItem { id: number; kind: string; stars: number; usd: number; at: string | null; item: string }
export interface FanInsights {
  timeline: SpendItem[]; purchases: number; bought: number; tips: number; average_stars: number; average_usd: number;
  biggest: SpendItem | null;
  not_bought: { message_id: number; kind: string; stars: number; sent_at: string | null; item: string }[];
  fields: FanFieldDef[]; values: Record<string, string>;
}
export interface InboxSetup {
  categories: InboxCategory[];
  filters: InboxFilter[];
  counts: { all: number; unread: number; snoozed?: number; categories: Record<string, number>; filters: Record<string, number> };
  fields?: FanFieldDef[];
  colors: string[];
  icons: string[];
}
export interface InboxFilterInput {
  name: string; color: string; icon: string; shared: boolean; match: string; conditions: InboxCondition[]; sort: string | null;
}
export interface OrganizeInput {
  category_id?: number; clear_category?: boolean; add_tags?: string[]; remove_tags?: string[];
  muted?: boolean; archived?: boolean; do_not_message?: boolean; unread?: boolean;
}

export const inboxApi = {
  /** Unread chats for every account the person may see, in one call. */
  unreadByAccount: (): Promise<{ accounts: Record<string, number>; total: number }> => request("/inbox/unread-by-account"),
  setup: (accountId: number | null): Promise<InboxSetup> =>
    request(`/inbox/setup${accountId ? `?account_id=${accountId}` : ""}`),
  chats: (params: Record<string, string | number | boolean | null | undefined>) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== null && value !== undefined && value !== "") query.set(key, String(value));
    }
    return request(`/inbox/chats?${query}`);
  },
  organize: (ids: number[], data: OrganizeInput) =>
    request("/inbox/organize", { method: "POST", body: JSON.stringify({ conversation_ids: ids, ...data }) }),
  pin: (id: number, pinned: boolean, team = false) =>
    request(`/inbox/chats/${id}/pin`, { method: "POST", body: JSON.stringify({ pinned, team }) }),
  addCategory: (data: { name: string; color: string; icon: string }) =>
    request("/inbox/categories", { method: "POST", body: JSON.stringify(data) }),
  editCategory: (id: number, data: { name: string; color: string; icon: string }) =>
    request(`/inbox/categories/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteCategory: (id: number) => request(`/inbox/categories/${id}`, { method: "DELETE" }),
  addFilter: (data: InboxFilterInput) => request("/inbox/filters", { method: "POST", body: JSON.stringify(data) }),
  editFilter: (id: number, data: InboxFilterInput) =>
    request(`/inbox/filters/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  duplicateFilter: (id: number) => request(`/inbox/filters/${id}/duplicate`, { method: "POST" }),
  reorderFilters: (ids: number[]) => request("/inbox/filters/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
  deleteFilter: (id: number) => request(`/inbox/filters/${id}`, { method: "DELETE" }),
};

/** Teamwork on a chat. None of these send anything to a fan. */
export const teamworkApi = {
  team: (): Promise<TeamMember[]> => request("/inbox/team"),
  notes: (id: number): Promise<ThreadNote[]> => request(`/inbox/chats/${id}/notes`),
  addNote: (id: number, text: string, mentions: { role: string; id: number }[]): Promise<ThreadNote> =>
    request(`/inbox/chats/${id}/notes`, { method: "POST", body: JSON.stringify({ text, mentions }) }),
  deleteNote: (id: number, noteId: number) => request(`/inbox/chats/${id}/notes/${noteId}`, { method: "DELETE" }),
  handoff: (id: number, chatterId: number, note: string) =>
    request(`/inbox/chats/${id}/handoff`, { method: "POST", body: JSON.stringify({ chatter_id: chatterId, note }) }),
  snooze: (id: number, until: string | null) =>
    request(`/inbox/chats/${id}/snooze`, { method: "POST", body: JSON.stringify({ until }) }),
  insights: (id: number): Promise<FanInsights> => request(`/inbox/chats/${id}/insights`),
  setFields: (id: number, values: Record<string, string>) =>
    request(`/inbox/chats/${id}/fields`, { method: "PATCH", body: JSON.stringify({ values }) }),
  addField: (name: string, kind: string): Promise<FanFieldDef> =>
    request("/inbox/fields", { method: "POST", body: JSON.stringify({ name, kind }) }),
  deleteField: (id: number) => request(`/inbox/fields/${id}`, { method: "DELETE" }),
};

// Channels and groups the agency manages, and where the Stars are
export interface StarsOf { balance?: number | null; available?: number | null; earned?: number | null; withdrawal_enabled?: boolean; error?: string }
export interface ManagedChat {
  id: number; account_id: number; account_name: string | null; kind: "channel" | "group"; title: string; username: string | null;
  role: string; members: number | null; checked_at: string | null;
}
export interface ChatCandidate { tg_id: number; kind: "channel" | "group"; title: string; role: string; members: number | null; added: boolean }
export interface ChannelPost {
  id: number; date: string; text: string; views: number | null; reactions: number; star_reactions: number; comments: number | null;
  paid_stars: number | null; pinned: boolean; media: string | null;
}
export interface ChannelOverview extends ManagedChat {
  stale: boolean; error?: string;
  growth: { day: string; members: number }[];
  recorded_sales: { count: number; stars: number };
  overview: {
    members: number | null; paid_media_allowed: boolean; paid_reactions: boolean; can_post: boolean; avg_views: number | null;
    stars: StarsOf | null;
    income: { paid_posts: number; paid_post_stars: number; subscriptions: number; subscription_stars: number; reactions: number; reaction_stars: number; counted: number } | null;
    posts: ChannelPost[];
  } | null;
}
export interface StarBalances {
  accounts: ({ account_id: number; name: string } & StarsOf)[];
  bots: { username: string; used_by: string[]; balance?: number; earned?: number; withdrawn?: number; refunded_or_spent?: number; payments?: number; error?: string }[];
  channels: ({ id: number; title: string; kind: string } & StarsOf)[];
  recorded: Record<string, { sales: number; stars: number }>;
  read_at: string;
}
export interface BotPayment { at: string | null; stars: number; direction: "in" | "out"; what: string; who: string | null }
export interface BotStars {
  username: string | null; used_by: string[]; balance?: number; earned?: number; withdrawn?: number; refunded_or_spent?: number;
  payments?: number; recent?: BotPayment[]; complete?: boolean; error?: string;
}
export interface BotsPage { bots: BotStars[]; recorded: { sales: number; stars: number }; usd_per_star: number; read_at: string }
export interface SubscriptionLink { link: string; title: string | null; stars: number | null; joined: number; expired: number; revoked: boolean }
export interface ChannelPerson { user_id: number; name: string; date?: string; since?: string; what?: string; text?: string; expired?: boolean; conversation_id: number | null }
export interface NewChannelPost { text: string; vault_item_ids: number[]; stars: number | null; poll: { question: string; options: string[]; multiple: boolean } | null; pin: boolean }

export const channelsApi = {
  list: kept<{ channels: ManagedChat[]; usd_per_star?: number }>("/channels"),
  candidates: (accountId: number): Promise<{ chats: ChatCandidate[] }> => request(`/channels/candidates?account_id=${accountId}`),
  add: (accountId: number, tgId: number): Promise<ManagedChat> => post("/channels", { account_id: accountId, tg_id: tgId }),
  remove: (id: number) => request(`/channels/${id}`, { method: "DELETE" }),
  balances: keptFresh<StarBalances>("/channels/balances"),
  bots: keptFresh<BotsPage>("/channels/bots"),
  overview: keptBy<[number], ChannelOverview>((id) => `/channels/${id}`),
  post: (id: number, body: NewChannelPost): Promise<{ post_id: number }> => post(`/channels/${id}/posts`, body),
  editPost: (id: number, postId: number, text: string) => request(`/channels/${id}/posts/${postId}`, { method: "PATCH", body: JSON.stringify({ text }) }),
  deletePost: (id: number, postId: number) => request(`/channels/${id}/posts/${postId}`, { method: "DELETE" }),
  pinPost: (id: number, postId: number, pinned: boolean) => post(`/channels/${id}/posts/${postId}/pin`, { pinned }),
  comments: (id: number, postId: number): Promise<{ comments: ChannelPerson[] }> => request(`/channels/${id}/posts/${postId}/comments`),
  members: keptBy<[number], { events: ChannelPerson[] }>((id) => `/channels/${id}/members`),
  links: keptBy<[number], { links: SubscriptionLink[] }>((id) => `/channels/${id}/subscription-links`),
  createLink: (id: number, stars: number, title: string): Promise<SubscriptionLink> => post(`/channels/${id}/subscription-links`, { stars, title }),
  revokeLink: (id: number, link: string) => post(`/channels/${id}/subscription-links/revoke`, { link }),
  subscribers: (id: number, link: string): Promise<{ subscribers: ChannelPerson[] }> => post(`/channels/${id}/subscription-links/subscribers`, { link }),
  syncSales: (id: number): Promise<{ added: number }> => post(`/channels/${id}/sync-sales`),
  ofFan: (conversationId: number): Promise<{ channels: FanChannel[] }> => request(`/channels/of-fan/${conversationId}`),
};

export interface FanChannel { channel_id: number; title: string; kind: string; since: string | null; subscriber: boolean; subscription_until: string | null }

// Content menus and tip games, sold by the creator account's bot
export interface MenuItemRow { id?: number; section: string; name: string; teaser: string | null; price: number | null; vault_ids: number[]; is_custom: boolean; sold?: number }
export interface SellMenu { id: number; account_id: number; account_name: string | null; name: string; intro: string | null; is_active: boolean; ends_at: string | null; ended: boolean; link: string | null; preview: string; items: MenuItemRow[] }
export interface PrizeRow { id?: number; label: string; weight: number; vault_item_id: number | null; percent?: number }
export interface SellGame { id: number; account_id: number; account_name: string | null; kind: string; name: string; intro: string | null; price: number; is_active: boolean; plays: number; link: string | null; preview: string; prizes: PrizeRow[] }
export interface AuctionBidRow { id: number; fan_name: string | null; amount: number; offered_at: string | null; created_at: string }
export interface SellAuction { id: number; account_id: number; account_name: string | null; name: string; intro: string | null; start_price: number; min_raise: number; ends_at: string; ended: boolean; vault_item_id: number | null; status: "open" | "paid" | "cancelled"; link: string | null; bids: AuctionBidRow[] }
export interface AuctionBody { account_id: number; name: string; intro: string | null; start_price: number; min_raise: number; ends_at: string; vault_item_id: number | null }
export interface SellGoal { id: number; account_id: number; account_name: string | null; name: string; intro: string | null; target: number; amounts: number[]; reward_label: string; vault_item_id: number | null; raised: number; tippers: number; link: string | null }
export interface GoalBody { account_id: number; name: string; intro: string | null; target: number; amounts: number[]; reward_label: string; vault_item_id: number | null }
export interface SellTodo { id: number; account_id: number; conversation_id: number | null; fan_name: string | null; kind: "custom" | "prize"; text: string; created_at: string }
export interface SellPlay { id: number; game: string; fan_name: string | null; prize: string; roll: number; odds: { label: string; percent: number }[]; delivered: boolean; created_at: string }
export interface SellSale { id: number; kind: string; place: string; paid_to: string; stars: number; fan_name: string | null; created_at: string; refunded_at: string | null; can_refund: boolean }
export interface SellEverything { menus: SellMenu[]; games: SellGame[]; auctions: SellAuction[]; goals: SellGoal[]; todos: SellTodo[]; game_kinds: Record<string, string>; sections: string[]; plays?: SellPlay[]; sales?: SellSale[] }
export interface MenuBody { account_id: number; name: string; intro: string | null; is_active: boolean; ends_at: string | null; items: MenuItemRow[] }
export interface GameBody { account_id: number; kind: string; name: string; intro: string | null; price: number; is_active: boolean; prizes: PrizeRow[] }
export type SellTarget = { conversation_id: number; text?: string } | { channel_id: number; text?: string };

export const sellApi = {
  all: kept<SellEverything>("/sell"),
  saveMenu: (id: number | null, body: MenuBody): Promise<SellMenu> =>
    id ? request(`/sell/menus/${id}`, { method: "PUT", body: JSON.stringify(body) }) : post("/sell/menus", body),
  deleteMenu: (id: number) => request(`/sell/menus/${id}`, { method: "DELETE" }),
  saveGame: (id: number | null, body: GameBody): Promise<SellGame> =>
    id ? request(`/sell/games/${id}`, { method: "PUT", body: JSON.stringify(body) }) : post("/sell/games", body),
  deleteGame: (id: number) => request(`/sell/games/${id}`, { method: "DELETE" }),
  createAuction: (body: AuctionBody): Promise<SellAuction> => post("/sell/auctions", body),
  cancelAuction: (id: number) => request(`/sell/auctions/${id}`, { method: "DELETE" }),
  offerAuction: (id: number): Promise<SellAuction> => post(`/sell/auctions/${id}/offer`),
  createGoal: (body: GoalBody): Promise<SellGoal> => post("/sell/goals", body),
  endGoal: (id: number) => request(`/sell/goals/${id}`, { method: "DELETE" }),
  send: (what: "menus" | "games" | "auctions" | "goals", id: number, target: SellTarget) => post(`/sell/${what}/${id}/send`, target),
  todoDone: (id: number) => post(`/sell/todos/${id}/done`),
  refund: (saleId: number) => post(`/sell/sales/${saleId}/refund`),
  leaderboard: keptBy<[number], { top: { conversation_id: number; fan_name: string | null; stars: number; sales: number }[] }>((days) => `/sell/leaderboard?days=${days}`),
};

// ---------- teams and pay ----------

export interface Team {
  id: number; name: string; commission_pct: number | null; commission_mode: "individual" | "group";
  member_ids: number[]; account_ids: number[];
}
export interface TeamChatter { id: number; name: string; is_active: boolean; team_id: number | null; commission_pct: number | null }
export interface TeamsPage { teams: Team[]; chatters: TeamChatter[]; accounts: { id: number; name: string }[] }
export type TeamBody = Partial<Pick<Team, "name" | "commission_pct" | "commission_mode" | "member_ids" | "account_ids">>;
export interface PayRange { from: string; to: string; timezone: string; usd_per_star: number }
export interface PayRow {
  id: number; name: string; is_active: boolean; team_id: number | null; team: string | null;
  sales: number; stars: number; usd: number; rate: number; rate_from: "own" | "team" | "group" | "none"; commission: number;
}
export interface PayTeam {
  id: number; name: string; commission_pct: number | null; commission_mode: "individual" | "group"; members: number;
  /** members who are turned on: a shared pot is split among these only */
  sharing?: number;
  sales: number; stars: number; usd: number; pot: number | null; share: number | null; commission: number;
}
export interface PaySummary {
  range: PayRange; chatters: PayRow[]; teams: PayTeam[]; total: { sales: number; stars: number; usd: number; commission: number };
  earned?: { sales: number; stars: number; usd: number };   // the whole agency in the period, sales with no sender included
}
export interface MyPay {
  range: PayRange; name: string; sales: number; stars: number; usd: number; buyers: number; average_stars: number; previous_stars: number;
  rate: number; rate_from: PayRow["rate_from"]; commission: number;
  team: { name: string; commission_mode: "individual" | "group"; members: number; stars?: number; usd?: number; pot?: number; sharing?: number } | null;
  days: { day: string; sales: number; stars: number }[];
  accounts: { name: string; sales: number; stars: number }[];
  types: { type: string; sales: number; stars: number }[];
  recent: { at: string; fan: string; type: string; stars: number; account: string }[];
}

const period = (start: string, end: string) => `?start=${start}&end=${end}`;
export const teamsApi = {
  list: kept<TeamsPage>("/teams"),
  create: (body: TeamBody): Promise<{ id: number }> => post("/teams", body),
  update: (id: number, body: TeamBody) => request(`/teams/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  remove: (id: number) => request(`/teams/${id}`, { method: "DELETE" }),
  setRate: (chatterId: number, pct: number | null) =>
    request(`/teams/chatter/${chatterId}/rate`, { method: "PUT", body: JSON.stringify({ commission_pct: pct }) }),
};
export const payApi = {
  summary: keptBy<[string, string], PaySummary>((start, end) => `/pay/summary${period(start, end)}`),
  mine: keptBy<[string, string], MyPay>((start, end) => `/pay/me${period(start, end)}`),
};
