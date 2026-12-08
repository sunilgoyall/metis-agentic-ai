import {
  ALLOWED_VOICES,
  buildCurrentDateTimeContext,
  FAST_TEXT_MODELS,
  formatApiError,
  getApiKey,
  getCorsHeaders,
  isFailoverStatus,
  METIS_SYSTEM_PROMPT,
  sseResponseHeaders,
  streamGeminiRest,
  synthesizeTtsEdge,
} from "../_edge-gemini.mjs";

export const config = {
  runtime: "edge",
};

/**
 * Zero-cold-start Vercel Edge Streaming Function for `/api/live/voice-turn-stream`.
 * Single multimodal Gemini call (audio + optional video + text -> streamed transcript
 * + streamed reply + immediate sentence-pipelined TTS) at the user's nearest Edge PoP.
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
          videoBase64 = "",
          videoMimeType = "image/jpeg",
          history = [],
          voiceName = "Kore",
          systemInstruction = "",
          enableTools = true,
          clientTimeZone = "",
        } = body ?? {};

        const trimmedText = String(text || "").trim();
        const hasAudio =
          typeof audioBase64 === "string" && audioBase64.trim().length > 20;
        const hasVideo =
          typeof videoBase64 === "string" && videoBase64.trim().length > 20;

        if (!trimmedText && !hasAudio) {
          sendEvent({
            type: "error",
            message: "Provide spoken audio or a text message.",
          });
          finish();
          return;
        }

        const safeVoice = ALLOWED_VOICES.has(String(voiceName))
          ? String(voiceName)
          : "Kore";

        if (!hasAudio && trimmedText) {
          sendEvent({ type: "transcript", text: trimmedText });
        }

        const dateTimeCtx = buildCurrentDateTimeContext(clientTimeZone);
        const recentHistory = Array.isArray(history)
          ? history
              .slice(-8)
              .map(
                (h) =>
                  `${h.role === "assistant" || h.role === "model" ? "Metis" : "User"}: ${String(
                    h.text || ""
                  ).slice(0, 320)}`
              )
              .join("\n")
          : "";

        const parts = [];
        if (hasAudio) {
          parts.push({
            inlineData: {
              data: String(audioBase64).trim(),
              mimeType: String(mimeType || "audio/wav"),
            },
          });
        }
        if (hasVideo) {
          parts.push({
            inlineData: {
              data: String(videoBase64).trim(),
              mimeType: String(videoMimeType || "image/jpeg"),
            },
          });
        }

        const formatInstructions = hasAudio
          ? [
              "Output format (strict, no markdown fences):",
              "Line 1: USER: <accurate verbatim transcript of the user's audio>",
              "Line 2: REPLY: <concise, natural 1-3 sentence spoken answer suitable for TTS — no markdown bullets or raw URLs>",
              enableTools
                ? "Optional trailing lines only if explicitly requested: MEMORY: <concise fact> or HANDOFF: <chat|image|video|audio|live-translate|analyze|documents|music|medical>|<prompt>"
                : "",
            ]
              .filter(Boolean)
              .join("\n")
          : [
              `User message: "${trimmedText}"`,
              "Reply directly with a concise, natural 1-3 sentence spoken answer suitable for TTS (no markdown bullets or raw URLs).",
              enableTools
                ? "Only if the user explicitly asks to remember a fact or open a studio, add a final line: MEMORY: <fact> or HANDOFF: <studio>|<prompt>."
                : "",
            ]
              .filter(Boolean)
              .join("\n");

        const turnPrompt = [
          hasVideo
            ? "An image frame from the user's live camera/screen is attached."
            : "",
          recentHistory ? `Recent conversation:\n${recentHistory}` : "",
          trimmedText && hasAudio ? `User note: "${trimmedText}"` : "",
          formatInstructions,
        ]
          .filter(Boolean)
          .join("\n\n");

        parts.push({ text: turnPrompt });

        const sysInst = [
          METIS_SYSTEM_PROMPT,
          dateTimeCtx,
          String(systemInstruction || "").trim(),
          "You are operating in Metis Live Voice mode. Respond immediately, warmly, and concisely in plain spoken prose.",
        ]
          .filter(Boolean)
          .join("\n\n");

        let userTranscript = trimmedText;
        let assistantText = "";
        const toolEvents = [];
        const validStudios = new Set([
          "chat",
          "image",
          "video",
          "audio",
          "live-translate",
          "analyze",
          "documents",
          "music",
          "medical",
        ]);

        let ttsChain = Promise.resolve();
        let ttsSentenceBuffer = "";
        let ttsChunkCount = 0;

        const enqueueTtsSentence = (sentence) => {
          const clean = sentence.replace(/\s+/g, " ").trim();
          if (clean.length < 2) return;
          ttsChunkCount += 1;
          ttsChain = ttsChain.then(async () => {
            const audioOut = await synthesizeTtsEdge({
              apiKey,
              text: clean,
              voiceName: safeVoice,
              style: "Natural, warm, clear conversational assistant voice",
            }).catch(() => "");
            if (audioOut) {
              sendEvent({
                type: "audio",
                audioBase64: audioOut,
                mimeType: "audio/wav",
              });
            }
          });
        };

        const pushReplyText = (delta) => {
          if (!delta) return;
          assistantText += delta;
          sendEvent({ type: "text_delta", text: delta });
          ttsSentenceBuffer += delta;

          while (true) {
            const pattern =
              ttsChunkCount === 0
                ? /^([\s\S]{28,}?[.!?।\n])(?:\s+|$)/
                : /^([\s\S]{85,}?[.!?।\n])(?:\s+|$)/;
            const match = ttsSentenceBuffer.match(pattern);
            if (match) {
              enqueueTtsSentence(match[1]);
              ttsSentenceBuffer = ttsSentenceBuffer.slice(match[0].length);
            } else if (ttsSentenceBuffer.length >= 220) {
              const cutIdx = ttsSentenceBuffer.lastIndexOf(" ", 200);
              const idx = cutIdx > 60 ? cutIdx : 200;
              enqueueTtsSentence(ttsSentenceBuffer.slice(0, idx));
              ttsSentenceBuffer = ttsSentenceBuffer.slice(idx).trimStart();
            } else {
              break;
            }
          }
        };

        const handleControlLine = (line) => {
          const trimmed = line.trim();
          if (/^MEMORY:\s*/i.test(trimmed)) {
            const fact = trimmed.replace(/^MEMORY:\s*/i, "").trim();
            if (enableTools && fact) {
              toolEvents.push({
                name: "save_memory",
                args: { fact },
                result: { saved: true, fact },
              });
            }
            return true;
          }
          if (/^HANDOFF:\s*/i.test(trimmed)) {
            const rest = trimmed.replace(/^HANDOFF:\s*/i, "");
            const [rawStudio = "", ...promptParts] = rest.split("|");
            const target = rawStudio.trim();
            const promptArg = promptParts.join("|").trim();
            if (enableTools && validStudios.has(target)) {
              toolEvents.push({
                name: "handoff_to_studio",
                args: { studio: target, prompt: promptArg },
                result: { queued: true, studio: target, prompt: promptArg },
              });
            }
            return true;
          }
          return false;
        };

        let succeeded = false;
        let lastErr;

        for (const model of FAST_TEXT_MODELS) {
          let yieldedAny = false;
          let phase = hasAudio ? "user_line" : "reply_body";
          let rawBuffer = "";
          let tailHold = "";

          try {
            await streamGeminiRest({
              apiKey,
              model,
              contents: [{ role: "user", parts }],
              systemInstruction: sysInst,
              thinkingLevel: "minimal",
              onChunk: (chunkText) => {
                if (!yieldedAny) {
                  console.log(
                    `[edge:live/voice] first_chunk | +${Date.now() - tStart}ms | model=${model}`
                  );
                }
                yieldedAny = true;

                if (phase === "user_line") {
                  rawBuffer += chunkText;
                  const nlIdx = rawBuffer.indexOf("\n");
                  if (nlIdx >= 0) {
                    const line1 = rawBuffer.slice(0, nlIdx).trim();
                    if (/^USER:\s*/i.test(line1)) {
                      userTranscript =
                        line1.replace(/^USER:\s*/i, "").trim() || "(Voice input)";
                      sendEvent({ type: "transcript", text: userTranscript });
                      rawBuffer = rawBuffer.slice(nlIdx + 1);
                      phase = "reply_prefix";
                    } else {
                      userTranscript = trimmedText || "(Voice input)";
                      sendEvent({ type: "transcript", text: userTranscript });
                      phase = "reply_body";
                      tailHold = rawBuffer;
                      rawBuffer = "";
                    }
                  } else if (
                    rawBuffer.length > 16 &&
                    !/^u?s?e?r?:?/i.test(rawBuffer.slice(0, 5))
                  ) {
                    userTranscript = trimmedText || "(Voice input)";
                    sendEvent({ type: "transcript", text: userTranscript });
                    phase = "reply_body";
                    tailHold = rawBuffer;
                    rawBuffer = "";
                  }
                }

                if (phase === "reply_prefix") {
                  const trimmedLeading = rawBuffer.replace(/^\s+/, "");
                  if (
                    trimmedLeading.length >= 6 ||
                    trimmedLeading.includes("\n")
                  ) {
                    tailHold = /^REPLY:\s*/i.test(trimmedLeading)
                      ? trimmedLeading.replace(/^REPLY:\s*/i, "")
                      : trimmedLeading;
                    rawBuffer = "";
                    phase = "reply_body";
                  } else {
                    return;
                  }
                } else if (phase === "reply_body") {
                  tailHold += chunkText;
                }

                if (phase === "reply_body" && tailHold) {
                  const safetyIdx = tailHold.lastIndexOf("\n");
                  if (safetyIdx >= 0) {
                    const completePart = tailHold.slice(0, safetyIdx + 1);
                    const lines = completePart.split("\n");
                    for (let i = 0; i < lines.length - 1; i += 1) {
                      const l = lines[i];
                      if (!handleControlLine(l)) {
                        pushReplyText(`${l}\n`);
                      }
                    }
                    tailHold = tailHold.slice(safetyIdx + 1);
                  }
                  if (
                    tailHold.length > 10 &&
                    !/^(?:MEMORY:|HANDOFF:)/i.test(tailHold.trimStart().slice(0, 9))
                  ) {
                    pushReplyText(tailHold);
                    tailHold = "";
                  }
                }
              },
            });

            if (phase === "user_line" && rawBuffer.trim()) {
              userTranscript =
                rawBuffer.replace(/^USER:\s*/i, "").trim() ||
                trimmedText ||
                "(Voice input)";
              sendEvent({ type: "transcript", text: userTranscript });
            } else if (phase === "reply_prefix" && rawBuffer.trim()) {
              pushReplyText(rawBuffer.replace(/^REPLY:\s*/i, "").trim());
            } else if (tailHold) {
              for (const l of tailHold.split("\n")) {
                if (!handleControlLine(l)) {
                  pushReplyText(l);
                }
              }
            }

            if (!yieldedAny || !assistantText.trim()) {
              lastErr = new Error("Model returned an empty response.");
              continue;
            }
            succeeded = true;
            break;
          } catch (err) {
            lastErr = err;
            const status = err?.status || 500;
            const rawText = err?.rawText || (err instanceof Error ? err.message : String(err));
            if (!yieldedAny && isFailoverStatus(status, rawText)) {
              continue;
            }
            throw err;
          }
        }

        if (!succeeded) {
          throw lastErr instanceof Error
            ? lastErr
            : new Error("Unable to process live voice turn.");
        }

        if (ttsSentenceBuffer.trim()) {
          enqueueTtsSentence(ttsSentenceBuffer.trim());
          ttsSentenceBuffer = "";
        }

        if (toolEvents.length > 0) {
          sendEvent({ type: "tools", toolEvents });
        }

        await ttsChain;

        sendEvent({
          type: "done",
          userTranscript: userTranscript || trimmedText || "(Voice input)",
          assistantText: assistantText.trim(),
        });
        console.log(
          `[edge:live/voice] done | +${Date.now() - tStart}ms | tts_clips=${ttsChunkCount}`
        );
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
