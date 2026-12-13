// Saltline Online relay for Cloudflare Workers.
//
// The game page (public/index.html) is served as a static asset. This script only handles /ws:
// every match code is one room, every room is one Durable Object, and a room does one job:
// keep each player's latest state and pass it on to everyone else in the room.
//
// Text frames, first character is the type:
//   client -> server   p<json>          my whole state (at most 4 KiB)
//                      ping             keep-alive, answered "pong" without waking the room
//   server -> client   h<json>          hello: { id, peers: { <id>: <state or null> } }
//                      p<id> <json>     state of player <id>
//                      j<id>            player joined
//                      l<id>            player left
import { DurableObject } from "cloudflare:workers";

const ROOM_NAME = /^[a-z0-9][a-z0-9_.-]{0,47}$/;
const PEER_ID = /^[a-z0-9]{6,24}$/;
const MAX_STATE = 4096; // bytes of JSON a player may publish
const MAX_PEERS = 32; // sockets per match room
const MAX_LOBBY = 300; // sockets in the lobby (everyone with the page open)
const MAX_RATE = 90; // messages per second per socket before the rest are dropped
const KEEP_SMALL = 120; // states this small are kept with the socket, so they survive the room sleeping

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws" || url.pathname === "/ws/") {
      if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket")
        return new Response("Saltline relay is running. The game connects here by WebSocket.\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
      if (request.method !== "GET") return new Response("Expected GET", { status: 400 });
      if (!originAllowed(request, url, env)) return new Response("Origin not allowed", { status: 403 });
      const room = url.searchParams.get("room") || "";
      const id = url.searchParams.get("id") || "";
      if (!ROOM_NAME.test(room) || !PEER_ID.test(id)) return new Response("Bad room or id", { status: 400 });
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
    }
    return new Response("Not found", { status: 404 });
  },
};

// Browsers always send Origin on a WebSocket. Only this site's own pages may use the relay,
// plus any extra sites listed in the ALLOWED_ORIGINS variable (comma separated, e.g. "https://my-game.pages.dev").
function originAllowed(request, url, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return true; // not a browser
  let host = "";
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  if (host === url.host) return true;
  const extra = String((env && env.ALLOWED_ORIGINS) || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return extra.includes("*") || extra.includes(origin);
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // socket -> { id, state (JSON text or null), kept (state stored with the socket), sec, n }
    this.peers = new Map();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.id) this.peers.set(ws, { id: a.id, state: a.p || null, kept: !!a.p, sec: 0, n: 0 });
    }
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const lobby = url.searchParams.get("room") === "lobby";
    // the same player reconnecting replaces their old socket
    for (const [ws, p] of this.peers)
      if (p.id === id) {
        this.peers.delete(ws);
        try {
          ws.close(4000, "replaced");
        } catch {}
      }
    if (this.peers.size >= (lobby ? MAX_LOBBY : MAX_PEERS)) return new Response("Room is full", { status: 503 });

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id });
    const others = {};
    for (const p of this.peers.values()) others[p.id] = p.state ? JSON.parse(p.state) : null;
    this.peers.set(server, { id, state: null, kept: false, sec: 0, n: 0 });
    server.send("h" + JSON.stringify({ id, peers: others }));
    this.broadcast("j" + id, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    const p = this.peers.get(ws);
    if (!p || typeof message !== "string" || message.length < 3 || message[0] !== "p") return;
    const sec = (Date.now() / 1000) | 0;
    if (sec !== p.sec) ((p.sec = sec), (p.n = 0));
    if (++p.n > MAX_RATE) return;
    const json = message.slice(1);
    if (json.length > MAX_STATE || json[0] !== "{") return;
    try {
      const v = JSON.parse(json);
      if (!v || typeof v !== "object" || Array.isArray(v)) return;
    } catch {
      return;
    }
    p.state = json;
    if (json.length <= KEEP_SMALL) (ws.serializeAttachment({ id: p.id, p: json }), (p.kept = true));
    else if (p.kept) (ws.serializeAttachment({ id: p.id }), (p.kept = false));
    this.broadcast("p" + p.id + " " + json, ws);
  }

  webSocketClose(ws, code, reason) {
    this.drop(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {}
  }

  webSocketError(ws) {
    this.drop(ws);
  }

  drop(ws) {
    const p = this.peers.get(ws);
    if (!p) return;
    this.peers.delete(ws);
    this.broadcast("l" + p.id, ws);
  }

  broadcast(text, except) {
    for (const ws of this.peers.keys()) {
      if (ws === except) continue;
      try {
        ws.send(text);
      } catch {
        // a socket that cannot be written to is gone
        const p = this.peers.get(ws);
        this.peers.delete(ws);
        if (p) this.broadcast("l" + p.id, ws);
      }
    }
  }
}
