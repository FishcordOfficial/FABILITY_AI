const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) throw new Error("Request is too large.");
  }
  return JSON.parse(raw || "{}");
}

function extractText(payload) {
  const result = payload && payload.result;
  if (typeof result === "string") return result;
  if (!result || typeof result !== "object") return "";
  if (typeof result.response === "string") return result.response;
  if (typeof result.output_text === "string") return result.output_text;
  const candidates = result.candidates || result.outputs;
  if (Array.isArray(candidates)) {
    for (const candidate of candidates) {
      const parts = candidate.content && candidate.content.parts;
      if (Array.isArray(parts)) {
        const text = parts.map(part => part.text || "").join("");
        if (text) return text;
      }
      if (typeof candidate.text === "string") return candidate.text;
    }
  }
  return "";
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "POST" && url.pathname === "/api/chat") {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;
    const model = process.env.CLOUDFLARE_AI_MODEL || "google/gemini-4-carbon";

    if (!accountId || !apiToken) {
      return sendJson(res, 503, { error: "Cloudflare is not configured yet. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to your server environment." });
    }

    try {
      const body = await readJson(req);
      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        return sendJson(res, 400, { error: "Send at least one chat message." });
      }
      const contents = body.messages.slice(-30).map(message => {
        const role = message.role === "assistant" ? "model" : "user";
        const text = typeof message.content === "string" ? message.content.slice(0, 12000) : "";
        return { role, parts: [{ text }] };
      }).filter(item => item.parts[0].text);

      const upstream = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${encodeURIComponent(model)}`,
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${apiToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ input: { contents } }),
          signal: AbortSignal.timeout(60000)
        }
      );

      const payload = await upstream.json().catch(() => ({}));
      if (!upstream.ok || payload.success === false) {
        const detail = Array.isArray(payload.errors) ? payload.errors.map(error => error.message).join("; ") : "";
        console.error("Cloudflare AI request failed:", upstream.status, detail);
        return sendJson(res, 502, { error: "Cloudflare AI request failed. Check the token permissions, account ID, and model availability." });
      }

      const reply = extractText(payload);
      if (!reply) {
        console.error("Unexpected Cloudflare AI response shape.");
        return sendJson(res, 502, { error: "Cloudflare returned a response format this app could not read." });
      }
      return sendJson(res, 200, { reply });
    } catch (error) {
      console.error("Chat endpoint error:", error.message);
      return sendJson(res, 500, { error: error.message === "Unexpected end of JSON input" ? "The request body was invalid." : "The server could not complete the AI request." });
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  const pathname = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.resolve(ROOT, "." + pathname);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, "index.html")) {
    res.writeHead(403); return res.end("Forbidden");
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff"
    });
    if (req.method === "HEAD") return res.end();
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`FABILITY AI running at http://localhost:${PORT}`);
});
