type WSEventHandler = (data: Record<string, unknown>) => void;

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

const MAX_RETRY_MS = 30000;
// The server pings every 25s, so a longer silence means the link is dead
const SILENCE_LIMIT_MS = 70000;
const POLICY_VIOLATION = 1008;
// Back on a tab that was hidden for longer than this: catch up without waiting for the link to notice
const AWAY_LIMIT_MS = 30000;

// "signed_out": the server refused the sign-in, so reconnecting by itself cannot work
export type WSStatus = "connecting" | "online" | "offline" | "signed_out";

/**
 * What a page does when the live link says the sign-in was refused ("auth_failed").
 * First time: one ordinary request. If the sign-in really is over, that request is refused too
 * and the user lands on the sign in page (lib/api.ts); otherwise the link is tried once more.
 * Refused again right after: sign in again.
 */
export async function settleRefusal(again: boolean, ask: () => Promise<unknown>, signIn: () => void, reconnect: () => void) {
  if (again) {
    signIn();
    return;
  }
  try {
    await ask();
  } catch {
    // Refused: the user is already on the way to sign in. No network: the link keeps trying.
  }
  reconnect();
}

class StarflowWS {
  private ws: WebSocket | null = null;
  private handlers: Map<string, Set<WSEventHandler>> = new Map();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private token: string | null = null;
  private attempts = 0;
  private wasOnline = false;
  // Sign-ins refused in a row. Back to 0 once one is accepted.
  private refusals = 0;
  private hiddenAt = 0;
  status: WSStatus = "offline";

  connect(token: string) {
    if (
      this.token === token &&
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    // After a refusal the token is empty: the page still has to catch up once the link is back
    if (this.token !== null && this.token !== token) this.wasOnline = false;
    this.token = token;
    this.attempts = 0;
    window.addEventListener("online", this.retryNow);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.doConnect();
  }

  private emit(type: string, data: Record<string, unknown>) {
    this.handlers.get(type)?.forEach((handler) => handler(data));
    this.handlers.get("*")?.forEach((handler) => handler(data));
  }

  private setStatus(status: WSStatus) {
    if (this.status === status) return;
    this.status = status;
    this.emit("status", { type: "status", status });
  }

  // Drop the socket without letting its close handler schedule a reconnect
  private closeSocket() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (!this.ws) return;
    this.ws.onopen = null;
    this.ws.onclose = null;
    this.ws.onerror = null;
    this.ws.onmessage = null;
    try {
      this.ws.close();
    } catch {}
    this.ws = null;
  }

  private watchForSilence() {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => {
      this.closeSocket();
      this.scheduleReconnect();
    }, SILENCE_LIMIT_MS);
  }

  private doConnect() {
    if (!this.token) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.closeSocket();
    this.setStatus("connecting");

    try {
      const socket = new WebSocket(`${WS_BASE}/ws`);
      this.ws = socket;
      this.watchForSilence();

      // The token goes in the first message so it never lands in URL logs
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "auth", token: this.token }));
      };

      socket.onmessage = (event) => {
        this.watchForSilence();
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }
        if (data.type === "ready") {
          this.attempts = 0;
          this.refusals = 0;
          this.setStatus("online");
          if (this.wasOnline) this.emit("reconnected", { type: "reconnected" });
          this.wasOnline = true;
          return;
        }
        this.emit(data.type as string, data);
      };

      socket.onclose = (event) => {
        this.closeSocket();
        if (event.code === POLICY_VIOLATION) {
          // The server refused the token; retrying with it cannot work. Say so, so the page
          // can check the sign-in and send the user to sign in instead of waiting forever.
          this.token = null;
          this.refusals += 1;
          this.setStatus("signed_out");
          this.emit("auth_failed", { type: "auth_failed", again: this.refusals > 1 });
          return;
        }
        this.scheduleReconnect();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || !this.token) return;
    this.setStatus("offline");
    const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** this.attempts) * (0.75 + Math.random() * 0.5);
    this.attempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.doConnect();
    }, delay);
  }

  private retryNow = () => {
    if (this.token && this.status !== "online") {
      this.attempts = 0;
      this.doConnect();
    }
  };

  // Phones freeze a hidden tab, and the link can die without saying so. Coming back
  // reconnects at once, or asks the page to catch up when the link still looks fine.
  private onVisibility = () => {
    if (document.hidden) {
      this.hiddenAt = Date.now();
      return;
    }
    const away = this.hiddenAt ? Date.now() - this.hiddenAt : 0;
    this.hiddenAt = 0;
    if (!this.token) return;
    if (this.status !== "online") this.retryNow();
    else if (away >= AWAY_LIMIT_MS) this.emit("reconnected", { type: "reconnected" });
  };

  /** Tell the server something small, like "I am typing in this chat". Dropped when offline. */
  send(data: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN && this.status === "online") {
      try { this.ws.send(JSON.stringify(data)); } catch {}
    }
  }

  on(type: string, handler: WSEventHandler) {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(handler);
    return () => {
      this.handlers.get(type)?.delete(handler);
    };
  }

  disconnect() {
    window.removeEventListener("online", this.retryNow);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.hiddenAt = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.token = null;
    this.wasOnline = false;
    this.refusals = 0;
    this.closeSocket();
    this.setStatus("offline");
  }
}

export const starflowWS = new StarflowWS();
