import {
  ALLOWED_VOICES,
  formatApiError,
  getApiKey,
  getCorsHeaders,
  sseResponseHeaders,
  synthesizeTtsEdge,
} from "../_edge-gemini.mjs";

export const config = {
  runtime: "edge",
};

/**
 * Zero-cold-start Vercel Edge Streaming Function for `/api/audio/tts-stream`.
 */
export default async function handler(request) {
  const origin = request.headers.get("origin") || "";
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: getCorsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", ...getCorsHeaders(origin) },
    });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const pushRaw = (str) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(str));
        } catch {
          closed = true;
        }
      };
      const sendEvent = (payload) => {
        pushRaw(`data: ${JSON.stringify(payload)}\n\n`);
      };
      const finish = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      pushRaw(": stream-open\n\n");

      try {
        const apiKey = getApiKey();
        if (!apiKey) {
          throw new Error("GEMINI_API_KEY is not set in environment.");
        }

        const { text = "", voiceName = "Kore", style = "" } = body ?? {};
        const trimmedText = String(text).trim().slice(0, 1400);
        if (!trimmedText) {
          sendEvent({ type: "error", message: "Enter text to convert into speech." });
          finish();
          return;
        }

        const safeVoice = ALLOWED_VOICES.has(String(voiceName))
          ? String(voiceName)
          : "Kore";
        const cleanStyle = style && String(style).trim() ? String(style).trim() : "";

        const rawSentences = trimmedText
          .split(/(?<=[.!?।\n])\s+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const chunks = [];
        for (const s of rawSentences) {
          if (chunks.length === 0) {
            if (s.length > 200) {
              chunks.push(s.slice(0, 180), s.slice(180));
            } else {
              chunks.push(s);
            }
            continue;
          }
          const limit = chunks.length === 1 ? 200 : 540;
          const last = chunks[chunks.length - 1];
          if (last.length + s.length + 1 <= limit) {
            chunks[chunks.length - 1] = `${last} ${s}`;
          } else if (s.length > 540) {
            for (let i = 0; i < s.length; i += 500) {
              chunks.push(s.slice(i, i + 500));
            }
          } else {
            chunks.push(s);
          }
        }
        if (chunks.length === 0) chunks.push(trimmedText);

        let emitted = 0;
        let lastChunkErr = null;
        for (let i = 0; i < chunks.length; i += 1) {
          try {
            const audioBase64 = await synthesizeTtsEdge({
              apiKey,
              text: chunks[i],
              voiceName: safeVoice,
              style: cleanStyle,
            });
            if (audioBase64) {
              emitted += 1;
              sendEvent({
                type: "audio",
                index: i,
                audioBase64,
                mimeType: "audio/wav",
              });
            }
          } catch (err) {
            lastChunkErr = err;
            const raw = err instanceof Error ? err.message : String(err);
            if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) break;
          }
        }

        if (emitted === 0) {
          const formatted = lastChunkErr ? formatApiError(lastChunkErr) : null;
          sendEvent({
            type: "error",
            message:
              formatted?.message || "No audio data returned by speech synthesis.",
          });
        } else {
          sendEvent({ type: "done", model: "metis-voice-studio" });
        }
        finish();
      } catch (err) {
        const formatted = formatApiError(err);
        sendEvent({ type: "error", message: formatted.message });
        finish();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: sseResponseHeaders(origin),
  });
}
