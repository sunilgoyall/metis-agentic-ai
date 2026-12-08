import {
  buildCurrentDateTimeContext,
  FAST_TEXT_MODELS,
  formatApiError,
  getApiKey,
  getCorsHeaders,
  isFailoverStatus,
  MEDICAL_SAFETY_SYSTEM_PROMPT,
  sseResponseHeaders,
  streamGeminiRest,
} from "../_edge-gemini.mjs";

export const config = {
  runtime: "edge",
};

/**
 * Zero-cold-start Vercel Edge Streaming Function for `/api/medical/chat-stream`.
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
          message = "",
          history = [],
          profileContext = "",
          authorizedRecords = [],
          clientTimeZone = "",
        } = body ?? {};

        const cleanMessage = String(message || "").trim();
        if (!cleanMessage) {
          sendEvent({ type: "error", message: "Please enter a health question." });
          finish();
          return;
        }

        const recordsContext =
          Array.isArray(authorizedRecords) && authorizedRecords.length > 0
            ? authorizedRecords
                .slice(0, 8)
                .map(
                  (r) =>
                    `[${r.category || "record"} | ${r.recordDate || "undated"}] ${
                      r.title || "Record"
                    }: ${String(r.summary || "").slice(0, 1200)}`
                )
                .join("\n")
            : "No personal documents authorized for this chat turn.";

        const historyText =
          Array.isArray(history) && history.length > 0
            ? history
                .slice(-10)
                .map(
                  (m) =>
                    `${m.role === "assistant" ? "Metis Health" : "User"}: ${String(
                      m.content || ""
                    ).slice(0, 1500)}`
                )
                .join("\n")
            : "";

        const promptText = [
          profileContext
            ? `Authorized User Health Profile:\n${String(profileContext).slice(0, 2000)}`
            : "",
          `Authorized Health Records:\n${recordsContext}`,
          historyText ? `Recent Conversation:\n${historyText}` : "",
          `Current User Question: ${cleanMessage}`,
          "Respond naturally, clearly, and empathetically using clean Markdown when helpful. Avoid repeating robotic legal disclaimers in every turn — instead communicate naturally like an informed healthcare guide, ask 1-2 targeted clarifying questions when useful, explain medical terms in plain language, and immediately advise calling 112 in India (or local emergency services) if red-flag symptoms appear.",
          "On the very last line of your response, append ONLY this compact metadata tag on its own line: [URGENCY: routine] or [URGENCY: soon] or [URGENCY: urgent] or [URGENCY: emergency]",
        ]
          .filter(Boolean)
          .join("\n\n");

        const sys = [
          MEDICAL_SAFETY_SYSTEM_PROMPT,
          buildCurrentDateTimeContext(String(clientTimeZone || "")),
        ]
          .filter(Boolean)
          .join("\n\n");

        const redFlagRegex =
          /\b(chest pain|chest tightness|chest pressure|heart attack|stroke|facial droop|slurred speech|shortness of breath|can'?t breathe|difficulty breathing|severe bleeding|uncontrolled bleeding|anaphylaxis|throat swelling|tongue swelling|seizure|unconscious|fainting|suicid|self-harm|kill myself|blue lips)\b/i;

        let urgencyLevel = redFlagRegex.test(cleanMessage) ? "emergency" : "routine";
        let fullReply = "";
        let holdBuffer = "";
        let succeeded = false;
        let lastErr;

        const emitReplyChunk = (text) => {
          if (!text) return;
          fullReply += text;
          sendEvent({ type: "chunk", text });
        };

        for (const candidate of FAST_TEXT_MODELS) {
          let yieldedAny = false;
          holdBuffer = "";
          fullReply = "";
          try {
            yieldedAny = await streamGeminiRest({
              apiKey,
              model: candidate,
              contents: [{ role: "user", parts: [{ text: promptText }] }],
              systemInstruction: sys,
              thinkingLevel: "minimal",
              onChunk: (delta) => {
                holdBuffer += delta;
                const safeCut = holdBuffer.length - 28;
                if (safeCut > 0) {
                  const bracketIdx = holdBuffer.lastIndexOf("[URGENCY:");
                  if (bracketIdx >= 0 && bracketIdx < safeCut) {
                    emitReplyChunk(holdBuffer.slice(0, bracketIdx));
                    holdBuffer = holdBuffer.slice(bracketIdx);
                  } else {
                    emitReplyChunk(holdBuffer.slice(0, safeCut));
                    holdBuffer = holdBuffer.slice(safeCut);
                  }
                }
              },
            });

            if (holdBuffer) {
              const match = holdBuffer.match(
                /\s*\[URGENCY:\s*(routine|soon|urgent|emergency)\]\s*$/i
              );
              if (match) {
                const parsedUrgency = match[1].toLowerCase();
                if (urgencyLevel !== "emergency") {
                  urgencyLevel = parsedUrgency;
                }
                emitReplyChunk(holdBuffer.slice(0, match.index ?? holdBuffer.length));
              } else {
                emitReplyChunk(holdBuffer);
              }
            }

            if (!yieldedAny || !fullReply.trim()) {
              lastErr = new Error("Medical AI returned an empty response.");
              continue;
            }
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

        if (!succeeded) {
          throw lastErr ?? new Error("Medical AI chat failed.");
        }

        const emergencyAlert = urgencyLevel === "emergency";
        const emergencyGuidance = emergencyAlert
          ? "Potential emergency symptoms detected. Please seek immediate emergency medical attention or call 112 in India (or your local emergency number) right away."
          : "";

        sendEvent({
          type: "meta",
          urgencyLevel,
          emergencyAlert,
          emergencyGuidance,
        });
        sendEvent({
          type: "done",
          reply: fullReply.trim(),
          urgencyLevel,
          emergencyAlert,
          emergencyGuidance,
        });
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
