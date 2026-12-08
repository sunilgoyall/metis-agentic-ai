import {
  ALLOWED_VOICES,
  FAST_TEXT_MODELS,
  formatApiError,
  getApiKey,
  getCorsHeaders,
  isFailoverStatus,
  sseResponseHeaders,
  streamGeminiRest,
  synthesizeTtsEdge,
} from "../_edge-gemini.mjs";

export const config = {
  runtime: "edge",
};

/**
 * Zero-cold-start Vercel Edge Streaming Function for `/api/live/translate-turn-stream`.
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

        const {
          audioBase64 = "",
          mimeType = "audio/wav",
          text = "",
          targetLanguageCode = "es-ES",
          targetLanguageLabel = "",
          echoTargetLanguage = false,
          voiceName = "Kore",
          glossary = "",
        } = body ?? {};

        const trimmedText = String(text || "").trim();
        const hasAudio =
          typeof audioBase64 === "string" && audioBase64.trim().length > 20;
        if (!trimmedText && !hasAudio) {
          sendEvent({
            type: "error",
            message: "Provide spoken audio or text to translate.",
          });
          finish();
          return;
        }

        const safeVoice = ALLOWED_VOICES.has(String(voiceName))
          ? String(voiceName)
          : "Kore";
        const targetDesc = String(
          targetLanguageLabel || targetLanguageCode || "Spanish"
        ).trim();

        const parts = [];
        if (hasAudio) {
          parts.push({
            inlineData: {
              data: String(audioBase64).trim(),
              mimeType: String(mimeType || "audio/wav"),
            },
          });
        }
        parts.push({
          text: [
            `Act as a real-time simultaneous interpreter translating into ${targetDesc} (${String(
              targetLanguageCode
            )}).`,
            hasAudio
              ? "Listen to the speaker's audio and output STRICTLY in this 3-line format (no markdown fences, no extra commentary):"
              : `Source text: "${trimmedText}". Output STRICTLY in this 3-line format (no markdown fences, no extra commentary):`,
            "SOURCE: <accurate original utterance>",
            "LANG: <detected source language name>",
            echoTargetLanguage
              ? `TRANSLATION: <natural, fluent spoken ${targetDesc} translation; if already in ${targetDesc}, repeat cleanly>`
              : `TRANSLATION: <natural, fluent spoken ${targetDesc} translation>`,
            glossary && String(glossary).trim()
              ? `Glossary:\n${String(glossary).trim()}`
              : "",
          ]
            .filter(Boolean)
            .join("\n"),
        });

        let sourceTranscript = trimmedText;
        let detectedLanguage = "";
        let translatedText = "";
        let succeeded = false;
        let lastErr;

        for (const model of FAST_TEXT_MODELS) {
          let yieldedAny = false;
          let fullRaw = "";
          try {
            yieldedAny = await streamGeminiRest({
              apiKey,
              model,
              contents: [{ role: "user", parts }],
              thinkingLevel: "minimal",
              onChunk: (delta) => {
                fullRaw += delta;
              },
            });

            if (!yieldedAny || !fullRaw.trim()) {
              lastErr = new Error("Empty translation response.");
              continue;
            }

            const lines = fullRaw
              .replace(/^```[\s\S]*?\n|```$/g, "")
              .trim()
              .split("\n");
            const transLines = [];
            let inTranslation = false;
            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line) continue;
              if (/^SOURCE:\s*/i.test(line)) {
                sourceTranscript =
                  line.replace(/^SOURCE:\s*/i, "").trim() || trimmedText;
                inTranslation = false;
              } else if (/^LANG:\s*/i.test(line)) {
                detectedLanguage = line.replace(/^LANG:\s*/i, "").trim();
                inTranslation = false;
              } else if (/^TRANSLATION:\s*/i.test(line)) {
                const firstPart = line.replace(/^TRANSLATION:\s*/i, "").trim();
                if (firstPart) transLines.push(firstPart);
                inTranslation = true;
              } else if (inTranslation) {
                transLines.push(line);
              }
            }

            translatedText = transLines.join(" ").trim() || fullRaw.trim();
            succeeded = true;
            break;
          } catch (err) {
            lastErr = err;
            const status = err?.status || 500;
            const rawText = err?.rawText || (err instanceof Error ? err.message : String(err));
            if (!yieldedAny && isFailoverStatus(status, rawText)) continue;
            throw err;
          }
        }

        if (!succeeded || !translatedText) {
          throw lastErr instanceof Error
            ? lastErr
            : new Error("Translation failed.");
        }

        sendEvent({
          type: "translation",
          sourceTranscript: sourceTranscript || trimmedText || "(Voice input)",
          translatedText,
          detectedLanguage,
        });

        const audioBase64Reply = await synthesizeTtsEdge({
          apiKey,
          text: translatedText,
          voiceName: safeVoice,
          style: `Clear, natural native speaker pronouncing ${targetDesc} fluently`,
        }).catch(() => "");

        if (audioBase64Reply) {
          sendEvent({
            type: "audio",
            audioBase64: audioBase64Reply,
            mimeType: "audio/wav",
          });
        }

        sendEvent({ type: "done" });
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
