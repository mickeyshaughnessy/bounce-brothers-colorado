import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const BOOKINGS_DIR = path.join(ROOT, "data");
const BOOKINGS_FILE = path.join(BOOKINGS_DIR, "bookings.json");
const MAX_BODY = 64 * 1024;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

const BLOCKED_PREFIXES = ["/data", "/node_modules", "/.git", "/.env"];
const BLOCKED_FILES = new Set([".env", "server.mjs"]);

function send(res, status, body, headers = {}) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(body ?? "");
  res.writeHead(status, {
    "content-length": payload.length,
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    ...headers,
  });
  res.end(payload);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) {
    crypto.timingSafeEqual(left, left);
    return false;
  }
  return crypto.timingSafeEqual(left, right);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error("payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function clip(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

async function loadBookings() {
  try {
    const raw = await fs.readFile(BOOKINGS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

async function handleBook(req, res) {
  if (req.method === "OPTIONS") {
    send(res, 204, "", {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
    });
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  let data;
  try {
    const raw = await readBody(req);
    data = raw ? JSON.parse(raw) : {};
  } catch (err) {
    sendJson(res, err.status || 400, {
      error: err.status === 413 ? "Payload too large" : "Invalid JSON",
    });
    return;
  }

  const booking = {
    id: crypto.randomUUID(),
    receivedAt: new Date().toISOString(),
    name: clip(data.name, 200),
    phone: clip(data.phone, 40),
    email: clip(data.email, 200),
    partyDate: clip(data.partyDate, 40),
    street: clip(data.street, 300),
    city: clip(data.city, 80),
    zip: clip(data.zip, 20),
    eventType: clip(data.eventType, 80),
    notes: clip(data.notes, 2000),
  };

  await fs.mkdir(BOOKINGS_DIR, { recursive: true });
  const list = await loadBookings();
  list.push(booking);
  await fs.writeFile(BOOKINGS_FILE, JSON.stringify(list, null, 2) + "\n", "utf8");

  const webhook = process.env.RESERVATION_WEBHOOK_URL;
  if (webhook) {
    try {
      await fetch(webhook, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(booking),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Persist succeeded; webhook failure must not fail the request.
    }
  }

  sendJson(res, 200, { ok: true, id: booking.id });
}

async function handleAdmin(req, res, url) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }
  const provided = url.searchParams.get("key") || "";
  if (!safeEqual(provided, adminKey)) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }
  const list = await loadBookings();
  sendJson(res, 200, { count: list.length, bookings: list });
}

function isBlocked(urlPath) {
  const lower = urlPath.toLowerCase();
  if (BLOCKED_PREFIXES.some((p) => lower === p || lower.startsWith(p + "/"))) return true;
  const base = path.basename(urlPath);
  if (base.startsWith(".") || BLOCKED_FILES.has(base)) return true;
  return false;
}

async function serveStatic(req, res, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    send(res, 400, "Bad request", { "content-type": "text/plain; charset=utf-8" });
    return;
  }

  if (decoded.includes("\0") || isBlocked(decoded)) {
    send(res, 404, "Not found", { "content-type": "text/plain; charset=utf-8" });
    return;
  }

  let relative = decoded === "/" ? "/index.html" : decoded;
  if (relative.endsWith("/")) relative += "index.html";

  const candidate = path.normalize(path.join(ROOT, relative));
  if (!candidate.startsWith(ROOT + path.sep) && candidate !== ROOT) {
    send(res, 403, "Forbidden", { "content-type": "text/plain; charset=utf-8" });
    return;
  }

  let filePath = candidate;
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) filePath = path.join(filePath, "index.html");
  } catch {
    if (!path.extname(filePath)) {
      const withHtml = filePath + ".html";
      try {
        await fs.access(withHtml);
        filePath = withHtml;
      } catch {
        send(res, 404, "Not found", { "content-type": "text/plain; charset=utf-8" });
        return;
      }
    } else {
      send(res, 404, "Not found", { "content-type": "text/plain; charset=utf-8" });
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || "application/octet-stream";
  const body = await fs.readFile(filePath);
  const cache =
    ext === ".html"
      ? "no-cache"
      : ext === ".png" || ext === ".svg" || ext === ".css" || ext === ".js"
        ? "public, max-age=86400"
        : "public, max-age=3600";
  send(res, 200, body, { "content-type": type, "cache-control": cache });
}

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || "localhost";
    const url = new URL(req.url || "/", `http://${host}`);
    const pathname = url.pathname;

    if (pathname === "/api/book") {
      await handleBook(req, res);
      return;
    }
    if (pathname === "/admin/bookings") {
      await handleAdmin(req, res, url);
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      send(res, 405, "Method not allowed", { "content-type": "text/plain; charset=utf-8" });
      return;
    }
    await serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: "Server error" });
  }
});

server.listen(PORT, () => {
  console.log("Bounce Brothers Colorado listening on port " + PORT);
});
