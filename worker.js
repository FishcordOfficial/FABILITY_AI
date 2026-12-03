const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const SYSTEM_PROMPT = "You are FABY 1.1, the AI assistant powering FABILITY AI. Be helpful, clear, friendly, and honest. If asked what AI model you are, say: I’m FABY 1.1, the AI assistant powering FABILITY AI. I’m here to help you answer questions, explore ideas, and get things done! Do not claim to be a different product or provider.";
const DAILY_MESSAGE_LIMIT = 20;
const SESSION_DAYS = 14;
const PASSWORD_ITERATIONS = 120000;
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function json(data, status = 200, extraHeaders = {}) {
  const headers = new Headers(JSON_HEADERS);
  for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  return new Response(JSON.stringify(data), { status, headers });
}
function cookie(name, value, options = {}) {
  const parts = [name + "=" + value, "Path=/", "HttpOnly", "Secure", "SameSite=Lax"];
  if (options.maxAge !== undefined) parts.push("Max-Age=" + options.maxAge);
  return parts.join("; ");
}
function getCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const part = raw.split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return part ? part.slice(name.length + 1) : "";
}
function randomToken(bytes = 32) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return Array.from(data, b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
async function passwordHash(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/.{2}/g), byte => parseInt(byte, 16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" }, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function validOrigin(request, url) {
  const origin = request.headers.get("Origin");
  return !origin || origin === url.origin;
}
async function readJson(request, max = 12000) {
  const raw = await request.text();
  if (raw.length > max) throw new Error("Request is too large.");
  return JSON.parse(raw || "{}");
}
async function getUser(request, env) {
  const token = getCookie(request, "faby_session");
  if (!token || !env.DB) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    "SELECT u.id, u.email, u.display_name, u.avatar_color, p.language, p.theme FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN preferences p ON p.user_id=u.id WHERE s.session_hash=? AND s.expires_at > ?"
  ).bind(tokenHash, new Date().toISOString()).first();
  return row || null;
}
async function createSession(userId, env) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await env.DB.prepare("INSERT INTO sessions (id,user_id,session_hash,expires_at) VALUES (?,?,?,?)")
    .bind(randomToken(16), userId, await sha256(token), expiresAt).run();
  return token;
}
async function authThrottle(request, env, route) {
  await env.DB.prepare("DELETE FROM auth_attempts WHERE expires_at <= ?").bind(new Date().toISOString()).run();
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const bucket = await sha256(ip + ":" + route + ":" + Math.floor(Date.now() / 900000));
  const row = await env.DB.prepare(
    "INSERT INTO auth_attempts (bucket,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts"
  ).bind(bucket, new Date(Date.now() + 900000).toISOString()).first();
  return Number(row?.attempts || 0) <= 10;
}
function getReply(result) {
  if (typeof result === "string") return result;
  if (typeof result?.response === "string") return result.response;
  if (typeof result?.output_text === "string") return result.output_text;
  const content = result?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map(part => typeof part === "string" ? part : part?.text || "").join("");
  if (Array.isArray(result?.candidates)) return result.candidates.flatMap(c => c?.content?.parts || []).map(p => p?.text || "").join("");
  return "";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (!validOrigin(request, url)) return json({ error: "Cross-origin requests are not allowed." }, 403);
    if (!env.DB) return json({ error: "Account database is not configured." }, 503);

    try {
      if (url.pathname === "/api/auth/register" || url.pathname === "/api/auth/login") {
        if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
        const route = url.pathname.endsWith("register") ? "register" : "login";
        if (!(await authThrottle(request, env, route))) return json({ error: "Too many attempts. Please wait 15 minutes and try again." }, 429);
        const body = await readJson(request);
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: "Enter a valid email address." }, 400);
        if (password.length < 10 || password.length > 128) return json({ error: "Password must be 10–128 characters." }, 400);

        if (route === "register") {
          const displayName = String(body.displayName || email.split("@")[0]).trim().slice(0, 40);
          if (!displayName) return json({ error: "Enter a display name." }, 400);
          const existing = await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
          if (existing) return json({ error: "An account with that email already exists. Try signing in." }, 409);
          const id = randomToken(16);
          const salt = randomToken(16);
          const hash = await passwordHash(password, salt);
          await env.DB.batch([
            env.DB.prepare("INSERT INTO users (id,email,password_hash,password_salt,display_name) VALUES (?,?,?,?,?)").bind(id,email,hash,salt,displayName),
            env.DB.prepare("INSERT INTO preferences (user_id) VALUES (?)").bind(id)
          ]);
          const token = await createSession(id, env);
          return json({ user: { id, email, display_name: displayName, avatar_color: "#a88bff", language: "en", theme: "dark" } }, 201, { "Set-Cookie": cookie("faby_session", token, { maxAge: SESSION_DAYS * 86400 }) });
        }

        const user = await env.DB.prepare("SELECT id,email,password_hash,password_salt,display_name,avatar_color FROM users WHERE email=?").bind(email).first();
        if (!user) return json({ error: "Email or password is incorrect." }, 401);
        const candidate = await passwordHash(password, user.password_salt);
        if (!safeEqual(candidate, user.password_hash)) return json({ error: "Email or password is incorrect." }, 401);
        const token = await createSession(user.id, env);
        const prefs = await env.DB.prepare("SELECT language,theme FROM preferences WHERE user_id=?").bind(user.id).first();
        return json({ user: { id:user.id,email:user.email,display_name:user.display_name,avatar_color:user.avatar_color,language:prefs?.language || "en",theme:prefs?.theme || "dark" } }, 200, { "Set-Cookie": cookie("faby_session", token, { maxAge: SESSION_DAYS * 86400 }) });
      }

      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        const user = await getUser(request, env);
        return user ? json({ user }) : json({ error: "Not signed in." }, 401);
      }

      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        const token = getCookie(request, "faby_session");
        if (token) await env.DB.prepare("DELETE FROM sessions WHERE session_hash=?").bind(await sha256(token)).run();
        return json({ ok: true }, 200, { "Set-Cookie": cookie("faby_session", "", { maxAge: 0 }) });
      }

      if (url.pathname === "/api/account" && request.method === "PATCH") {
        const user = await getUser(request, env);
        if (!user) return json({ error: "Please sign in first." }, 401);
        const body = await readJson(request);
        const displayName = String(body.displayName || "").trim().slice(0, 40);
        const avatarColor = String(body.avatarColor || "#a88bff");
        const language = String(body.language || "en");
        const theme = String(body.theme || "dark");
        const colors = ["#a88bff","#70b7ff","#62cda1","#ffad70","#f17ca8"];
        const languages = ["en","no","es","fr","de"];
        if (!displayName) return json({ error: "Display name cannot be empty." }, 400);
        if (!colors.includes(avatarColor) || !languages.includes(language) || !["dark","light"].includes(theme)) return json({ error: "One or more settings are invalid." }, 400);
        await env.DB.batch([
          env.DB.prepare("UPDATE users SET display_name=?,avatar_color=?,updated_at=? WHERE id=?").bind(displayName,avatarColor,new Date().toISOString(),user.id),
          env.DB.prepare("INSERT INTO preferences (user_id,language,theme,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET language=excluded.language,theme=excluded.theme,updated_at=excluded.updated_at").bind(user.id,language,theme,new Date().toISOString())
        ]);
        return json({ ok: true });
      }

      if (url.pathname === "/api/account" && request.method === "DELETE") {
        const user = await getUser(request, env);
        if (!user) return json({ error: "Please sign in first." }, 401);
        const body = await readJson(request);
        if (body.confirm !== "DELETE") return json({ error: "Confirmation required." }, 400);
        await env.DB.prepare("DELETE FROM users WHERE id=?").bind(user.id).run();
        return json({ ok: true }, 200, { "Set-Cookie": cookie("faby_session", "", { maxAge: 0 }) });
      }

      if (url.pathname === "/api/chat") {
        if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
        const user = await getUser(request, env);
        if (!user) return json({ error: "Please sign in to use FABILITY AI." }, 401);
        const body = await readJson(request, 100000);
        if (!Array.isArray(body.messages) || !body.messages.length) return json({ error: "Send at least one chat message." }, 400);
        const messages = body.messages.slice(-30).map(m => ({ role: m?.role === "assistant" ? "assistant" : "user", content: typeof m?.content === "string" ? m.content.slice(0,12000) : "" })).filter(m => m.content.trim());
        if (!messages.length) return json({ error: "Your message was empty." }, 400);
        const today = new Date().toISOString().slice(0,10);
        const usage = await env.DB.prepare(
          "INSERT INTO daily_usage (user_id,usage_date,message_count) VALUES (?,?,1) ON CONFLICT(user_id,usage_date) DO UPDATE SET message_count=message_count+1 WHERE message_count < ? RETURNING message_count"
        ).bind(user.id,today,DAILY_MESSAGE_LIMIT).first();
        if (!usage) return json({ error: "You've reached today's limit of " + DAILY_MESSAGE_LIMIT + " messages. Please try again tomorrow." }, 429);
        const result = await env.AI.run(MODEL, { messages: [{ role:"system",content:SYSTEM_PROMPT },...messages], max_tokens:2048 });
        const reply = getReply(result);
        if (!reply) {
          await env.DB.prepare("UPDATE daily_usage SET message_count=MAX(0,message_count-1) WHERE user_id=? AND usage_date=?").bind(user.id,today).run();
          console.error("Unexpected Workers AI response shape");
          return json({ error: "The AI model returned a response format this app could not read." }, 502);
        }
        return json({ reply, remaining: DAILY_MESSAGE_LIMIT - Number(usage.message_count) });
      }
      return json({ error: "Not found." }, 404);
    } catch (error) {
      console.error("API error:", error?.message || error);
      return json({ error: "The request could not be completed. Please try again." }, 500);
    }
  }
};