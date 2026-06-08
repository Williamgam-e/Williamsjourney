// =====================================================================
//  William's journey - SERVER RELAY (il "ponte") per l'online 1 vs 1.
//  Mette in contatto due giocatori tramite un CODICE e inoltra i messaggi
//  dell'uno all'altro. Funziona su internet e nel browser (WebSocket).
//  Avvio: npm install && npm start   (porta da variabile PORT, default 8920)
// =====================================================================
const WebSocket = require("ws");
const http = require("http");
const PORT = process.env.PORT || 8920;

// Server HTTP di base (risponde "OK" ai controlli di salute di Render/Fly),
// con il WebSocket agganciato sopra.
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("William relay OK");
});
const wss = new WebSocket.Server({ server: server });

const rooms = {}; // codice -> { host, guest }

function genCode() {
  const L = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // niente I/O per non confondere
  let c = "";
  for (let i = 0; i < 4; i++) c += L[Math.floor(Math.random() * L.length)];
  for (let i = 0; i < 2; i++) c += Math.floor(Math.random() * 10);
  return c;
}

wss.on("connection", (ws) => {
  ws.room = null;
  ws.role = null;

  ws.on("message", (data) => {
    let msg;
    try { msg = JSON.parse(data.toString()); } catch (e) { return; }

    if (msg.t === "host") {
      let code;
      do { code = genCode(); } while (rooms[code]);
      rooms[code] = { host: ws, guest: null };
      ws.room = code;
      ws.role = "host";
      ws.send(JSON.stringify({ t: "hosted", code: code }));

    } else if (msg.t === "join") {
      const code = (msg.code || "").toUpperCase();
      const r = rooms[code];
      if (!r || r.guest) {
        ws.send(JSON.stringify({ t: "error", msg: "Codice non trovato" }));
        return;
      }
      r.guest = ws;
      ws.room = code;
      ws.role = "client";
      r.host.send(JSON.stringify({ t: "start", role: "host" }));
      r.guest.send(JSON.stringify({ t: "start", role: "client" }));

    } else {
      // qualsiasi altro messaggio: inoltralo al partner
      const r = rooms[ws.room];
      if (!r) return;
      const other = ws.role === "host" ? r.guest : r.host;
      if (other && other.readyState === WebSocket.OPEN) other.send(data.toString());
    }
  });

  ws.on("close", () => {
    const r = rooms[ws.room];
    if (!r) return;
    const other = ws.role === "host" ? r.guest : r.host;
    if (other && other.readyState === WebSocket.OPEN) other.send(JSON.stringify({ t: "left" }));
    delete rooms[ws.room];
  });
});

server.listen(PORT, () => console.log("William relay attivo sulla porta " + PORT));
