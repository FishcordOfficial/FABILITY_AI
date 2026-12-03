const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const SYSTEM_PROMPT = "You are FABY 1.1, the AI assistant powering FABILITY AI. Be helpful, clear, friendly, and honest. If asked what AI model you are, say: I’m FABY 1.1, the AI assistant powering FABILITY AI. I’m here to help you answer questions, explore ideas, and get things done! Do not claim to be a different product or provider.";
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function getReply(result) {
  if (typeof result === "string") return result;
  if (typeof result?.response === "string") return result.response;
  if (typeof result?.output_text === "string") return result.output_text;
  const content = result?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map(part => typeof part === "string" ? part : part?.text || "").join("");
  }
  if (Array.isArray(result?.candidates)) {
    return result.candidates
      .flatMap(candidate => candidate?.content?.parts || [])
      .map(part => part?.text || "")
      .join("");
  }
  return "";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405);
      }

      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) {
        return json({ error: "Cross-origin requests are not allowed." }, 403);
      }

      const declaredLength = Number(request.headers.get("Content-Length") || 0);
      if (declaredLength > 100_000) {
        return json({ error: "Request is too large." }, 413);
      }

      try {
        const raw = await request.text();
        if (raw.length > 100_000) return json({ error: "Request is too large." }, 413);
        const body = JSON.parse(raw || "{}");

        if (!Array.isArray(body.messages) || body.messages.length === 0) {
          return json({ error: "Send at least one chat message." }, 400);
        }

        const messages = body.messages.slice(-30).map(message => {
          const role = message?.role === "assistant" ? "assistant" : "user";
          const content = typeof message?.content === "string" ? message.content.slice(0, 12000) : "";
          return { role, content };
        }).filter(message => message.content.trim());

        if (!messages.length) return json({ error: "Your message was empty." }, 400);

        const result = await env.AI.run(MODEL, {
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...messages
          ],
          max_tokens: 2048
        });

        const reply = getReply(result);
        if (!reply) {
          console.error("Unexpected Workers AI response shape", JSON.stringify(result).slice(0, 1500));
          return json({ error: "The AI model returned a response format this app could not read." }, 502);
        }

        return json({ reply });
      } catch (error) {
        console.error("Workers AI request failed:", error?.message || error);
        return json({ error: "FABY could not complete that request. Check that Workers AI is enabled and the selected model is available on your Cloudflare account." }, 502);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "Not found." }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};
