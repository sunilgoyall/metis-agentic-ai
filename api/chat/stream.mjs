import {
  buildCurrentDateTimeContext,
  FAST_TEXT_MODELS,
  formatApiError,
  formatMemoryBlock,
  getApiKey,
  getCorsHeaders,
  isFailoverStatus,
  METIS_SYSTEM_PROMPT,
  sseResponseHeaders,
  streamGeminiRest,
} from "../_edge-gemini.mjs";

export const config = {
  runtime: "edge",
};

const MODULE_LOADED_AT = Date.now();
let requestCount = 0;

/**
 * Zero-cold-start Vercel Edge Streaming Function for `/api/chat/stream`.
 * Runs at the user's nearest Edge PoP (e.g. Mumbai/Delhi), connects directly
 * to Gemini REST SSE (`gemini-2.5-flash` with `thinkingBudget: 0`), and
 * streams tokens immediately with zero buffering.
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

  const tStart = Date.now();
  requestCount += 1;
  const reqId = `chat-${tStart.toString(36)}-${requestCount}`;
  const isCold = requestCount === 1;

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  console.log(
    `[edge:chat/stream] ${reqId} start | ts=${tStart} | cold=${isCold} | module_age_ms=${tStart - MODULE_LOADED_AT} | body_ms=${Date.now() - tStart}`
  );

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

      // Immediately open the HTTP chunked stream through Vercel Edge
      pushRaw(": stream-open\n\n");

      try {
        const apiKey = getApiKey();
        if (!apiKey) {
          throw new Error("GEMINI_API_KEY is not set in environment.");
        }

        const {
          messages = [],
          model: requestedModel = "gemini-2.5-flash",
          thinkingLevel = "auto",
          useSearch = false,
          useUrlContext = false,
          systemInstruction = "",
          memories = [],
          clientTimeZone = "",
        } = body ?? {};

        if (!Array.isArray(messages) || messages.length === 0) {
          sendEvent({ type: "error", message: "Message list cannot be empty." });
          finish();
          return;
        }

        // Keep the latest 24 turns and only send heavy inline attachments on the latest 2 turns
        const trimmedMsgs = messages.slice(-24);
        const rawContents = [];
        for (let idx = 0; idx < trimmedMsgs.length; idx += 1) {
          const msg = trimmedMsgs[idx];
          const allowAttachments = idx >= trimmedMsgs.length - 2;
          const parts = [];
          if (allowAttachments && Array.isArray(msg.attachments)) {
            for (const att of msg.attachments) {
              if (att?.data && att?.mimeType) {
                parts.push({
                  inlineData: {
                    mimeType: att.mimeType,
                    data: att.data,
                  },
                });
              }
            }
          }
          if (msg.text && String(msg.text).trim()) {
            parts.push({ text: String(msg.text) });
          }
          if (parts.length === 0) continue;
          const role = msg.role === "model" ? "model" : "user";
          const prev = rawContents[rawContents.length - 1];
          if (prev && prev.role === role) {
            prev.parts.push(...parts);
          } else {
            rawContents.push({ role, parts });
          }
        }

        if (rawContents.length === 0) {
          sendEvent({
            type: "error",
            message: "Please enter a message or attach a file.",
          });
          finish();
          return;
        }

        const combinedSystem = [
          METIS_SYSTEM_PROMPT,
          `\n\n${buildCurrentDateTimeContext(clientTimeZone)}`,
          formatMemoryBlock(memories),
          systemInstruction && String(systemInstruction).trim()
            ? `\n\nUser persona/instructions:\n${String(systemInstruction).trim()}`
            : "",
        ]
          .filter(Boolean)
          .join("");

        const orderedModels =
          requestedModel === "gemini-2.5-flash-lite"
            ? ["gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-4-hydrogen", "gemini-3.1-flash-lite"]
            : FAST_TEXT_MODELS;

        const attempts = orderedModels.map((candidate) => ({
          candidate,
          allowSearch: Boolean(useSearch),
          allowUrl: Boolean(useUrlContext),
        }));
        if (useSearch || useUrlContext) {
          attempts.push(
            { candidate: "gemini-2.5-flash", allowSearch: false, allowUrl: false },
            { candidate: "gemini-2.5-flash-lite", allowSearch: false, allowUrl: false }
          );
        }

        const sourcesMap = new Map();
        let usedModel = orderedModels[0];
        let streamedSuccessfully = false;
        let lastStreamErr;
        let totalChunks = 0;

        for (const attempt of attempts) {
          let yieldedAny = false;
          const tGeminiReq = Date.now();
          console.log(
            `[edge:chat/stream] ${reqId} gemini_request | +${tGeminiReq - tStart}ms | model=${attempt.candidate} | search=${attempt.allowSearch}`
          );
          try {
            yieldedAny = await streamGeminiRest({
              apiKey,
              model: attempt.candidate,
              contents: rawContents,
              systemInstruction: combinedSystem,
              thinkingLevel,
              useSearch: attempt.allowSearch,
              useUrlContext: attempt.allowUrl,
              onChunk: (text) => {
                if (totalChunks === 0) {
                  const tFirst = Date.now();
                  console.log(
                    `[edge:chat/stream] ${reqId} gemini_first_chunk | +${tFirst - tStart}ms | gemini_ttfb_ms=${tFirst - tGeminiReq} | model=${attempt.candidate}`
                  );
                }
                totalChunks += 1;
                sendEvent({ type: "chunk", text });
              },
              onGrounding: (src) => {
                if (!sourcesMap.has(src.uri)) sourcesMap.set(src.uri, src);
              },
            });

            if (!yieldedAny) {
              lastStreamErr = new Error("Model returned an empty response.");
              continue;
            }
            usedModel = attempt.candidate;
            streamedSuccessfully = true;
            break;
          } catch (err) {
            lastStreamErr = err;
            const status = err?.status || 500;
            const rawText = err?.rawText || (err instanceof Error ? err.message : String(err));
            console.warn(
              `[edge:chat/stream] ${reqId} model_failed | +${Date.now() - tStart}ms | model=${attempt.candidate} | status=${status}`
            );
            if (!yieldedAny && isFailoverStatus(status, rawText)) {
              continue;
            }
            throw err;
          }
        }

        if (!streamedSuccessfully) {
          throw (
            lastStreamErr ??
            new Error("Unable to generate a response right now. Please try again.")
          );
        }

        if (sourcesMap.size > 0) {
          sendEvent({
            type: "grounding",
            sources: Array.from(sourcesMap.values()),
          });
        }

        sendEvent({ type: "done", model: usedModel });
        console.log(
          `[edge:chat/stream] ${reqId} done | +${Date.now() - tStart}ms | chunks=${totalChunks} | model=${usedModel}`
        );
        finish();
      } catch (err) {
        const formatted = formatApiError(err);
        console.error(
          `[edge:chat/stream] ${reqId} error | +${Date.now() - tStart}ms | msg=${formatted.message}`
        );
        sendEvent({
          type: "error",
          message: formatted.message,
          status: formatted.status,
        });
        finish();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: sseResponseHeaders(origin),
  });
}
