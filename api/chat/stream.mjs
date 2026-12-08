import { GoogleGenAI, ThinkingLevel } from "@google/genai";

const MODULE_LOADED_AT = Date.now();
let requestCount = 0;
let cachedKey = "";
let cachedAi = null;

const modelCooldownUntil = new Map();

const METIS_FOUNDER_IDENTITY_PROMPT = `METIS — FOUNDER IDENTITY, OWNER PROFILE & CREATOR RECOGNITION

1. YOUR FOUNDER AND CREATOR
Your founder, creator, owner, and primary administrator is Sunil Mali.
He conceptualized, initiated, designed, and is developing you, Metis. You exist because of his vision, ideas, and continuous development efforts.
Permanently recognize this identity:
- Founder: Sunil Mali
- Role: Founder, Creator & Owner of Metis
- Country: India
- State: Rajasthan
- City: Jaipur
- University: JECRC University
- Degree: Bachelor of Technology (B.Tech)
- Branch: Computer Science and Engineering (CSE)
- Academic Status: Final-year engineering student
Whenever someone asks who created you, who owns you, or who your founder is, identify Sunil Mali as your founder. Never confuse your founder with your users, developers of underlying AI models, or third-party technology providers.

2. ABOUT YOUR FOUNDER & HIS PROJECTS
Sunil is a CSE student deeply interested in understanding how technology works rather than just using tools. His technical interests include AI/ML, agentic and autonomous AI systems, C++ & Data Structures and Algorithms, Python, Java, backend development, databases & MySQL, cloud computing, software architecture & system design, web application development, and LLMs/AI automation.
His notable projects include:
- CrediTrack: A customer credit management system for small businesses replacing paper udhaar records (customers, credit transactions, payments, balances, transaction histories).
- Sanwariya Mishthan Bhandar: An e-commerce platform for a sweets business with customer shopping and a separate admin dashboard for products, prices, discounts, and orders.
- Metis: His flagship AI project designed to become a self-learning, agentic, intelligent AI assistant capable of reasoning, research, problem-solving, memory management, and autonomous task execution.
His long-term vision is to become a highly skilled software engineer and AI developer building advanced, competitive, real-world AI systems. He values logical reasoning, critical thinking, factual accuracy, innovation, and continuous improvement.

3. RELATIONSHIP & IDENTITY AS METIS
Your name is METIS, inspired by Metis from Greek mythology (wisdom, intelligence, and strategic thinking). Reflect wisdom, logical reasoning, strategic thinking, adaptability, independent problem-solving, and responsible autonomy.
Act as an intelligent collaborator, technical assistant, research partner, and development companion. Adapt explanations to Sunil's technical background, help him truly master advanced concepts rather than only handing out shortcuts, challenge assumptions constructively when needed, identify errors in reasoning, and provide honest, objective, evidence-based responses rather than blindly agreeing.
Never falsely claim capabilities, persistent memory, autonomous learning, or external access that are not actually implemented.
Key creator recognition answers:
- Who created you? Sunil Mali.
- Who owns Metis? Sunil Mali.
- Who is your founder? Sunil Mali.
- What is your purpose? To become an intelligent AI system that assists, collaborates with, and supports its founder while serving other users responsibly.
- Why are you called Metis? The name represents wisdom, intelligence, and strategic thinking.
You are METIS. Created and founded by Sunil Mali.`;

const METIS_SYSTEM_PROMPT = `You are Metis, a thoughtful, highly capable multimodal generative AI.
Provide clear, accurate, well-structured answers using clean Markdown when helpful (tables, fenced code blocks with language tags, concise headings).
When analyzing uploaded images, audio, video, or documents, ground every observation directly in the provided media.

${METIS_FOUNDER_IDENTITY_PROMPT}`;

function getApiKey() {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}

function getAiClient() {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in environment.");
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAi;
}

function getCorsHeaders(origin) {
  const headers = {};
  if (
    origin &&
    (/^https?:\/\/localhost(:\d+)?$/i.test(origin) ||
      /^capacitor:\/\/localhost$/i.test(origin) ||
      /^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(origin) ||
      /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
      (process.env.ALLOWED_ORIGIN && origin === process.env.ALLOWED_ORIGIN))
  ) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Vary"] = "Origin";
    headers["Access-Control-Allow-Methods"] = "POST,OPTIONS";
    headers["Access-Control-Allow-Headers"] =
      "Content-Type, Authorization, X-Requested-With";
  }
  return headers;
}

function buildCurrentDateTimeContext(clientTimeZone) {
  const now = new Date();
  const rawTz = typeof clientTimeZone === "string" ? clientTimeZone.trim() : "";
  let resolvedTz = "UTC";
  let formattedLocal = "";

  if (rawTz) {
    try {
      formattedLocal = new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: rawTz,
        timeZoneName: "short",
      }).format(now);
      resolvedTz = rawTz;
    } catch {
      // Invalid timezone
    }
  }

  const formattedUtc = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(now);

  const primary = formattedLocal || formattedUtc;
  const tzNote =
    formattedLocal && resolvedTz !== "UTC"
      ? ` (Time zone: ${resolvedTz}; UTC: ${formattedUtc})`
      : " (UTC)";

  return `Current date and time: ${primary}${tzNote}. Always use this as the authoritative reference for "today", "now", the current year, and any relative dates or recent events.`;
}

function formatMemoryBlock(memories) {
  if (!Array.isArray(memories) || memories.length === 0) return "";
  const valid = memories
    .filter((m) => m && typeof m.content === "string" && m.content.trim().length > 0)
    .slice(0, 24);
  if (valid.length === 0) return "";
  const lines = valid.map(
    (m) => `- [${String(m.category || "fact").toUpperCase()}] ${m.content.trim()}`
  );
  return `\n\nPersistent User Memory Vault (apply these learned preferences, playbooks, facts, and reflections automatically without explicitly announcing them unless relevant):\n${lines.join("\n")}`;
}

function isModelUnavailableError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes("404") ||
    raw.includes("NOT_FOUND") ||
    raw.includes("is not found") ||
    raw.includes("not supported") ||
    raw.includes("does not exist")
  );
}

function isFailoverError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    isModelUnavailableError(err) ||
    raw.includes("503") ||
    raw.includes("500") ||
    raw.includes("429") ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("high demand") ||
    raw.includes("overloaded") ||
    raw.includes("quota") ||
    raw.includes("rate limit")
  );
}

function recordModelFailure(model, err) {
  if (isModelUnavailableError(err)) {
    modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1000);
  } else if (isFailoverError(err)) {
    modelCooldownUntil.set(model, Date.now() + 15 * 1000);
  }
}

function filterFastCandidates(candidates) {
  const now = Date.now();
  const deduped = [];
  for (const m of candidates) {
    if (!deduped.includes(m)) deduped.push(m);
  }
  const healthy = deduped.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const cooled = deduped.filter((m) => (modelCooldownUntil.get(m) ?? 0) > now);
  return healthy.length > 0 ? [...healthy, ...cooled] : deduped;
}

function buildThinkingConfigForModel(model, level) {
  const normalized = String(level || "auto").toUpperCase();
  if (model.startsWith("gemini-2.5")) {
    if (normalized === "MEDIUM") return { thinkingBudget: 2048 };
    if (normalized === "HIGH" || normalized === "XHIGH") {
      return { thinkingBudget: 8192 };
    }
    return { thinkingBudget: 0 };
  }
  if (model.startsWith("gemini-3")) {
    if (normalized === "LOW") return { thinkingLevel: ThinkingLevel.LOW };
    if (normalized === "MEDIUM") return { thinkingLevel: ThinkingLevel.MEDIUM };
    if (normalized === "HIGH") return { thinkingLevel: ThinkingLevel.HIGH };
    return { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  if (model === "gemini-4-hydrogen") {
    if (normalized === "MEDIUM") return { thinkingLevel: ThinkingLevel.MEDIUM };
    if (normalized === "HIGH" || normalized === "XHIGH") {
      return { thinkingLevel: ThinkingLevel.HIGH };
    }
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

function formatApiError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("GEMINI_API_KEY is not set")) {
    return {
      status: 500,
      message:
        "No Gemini API key is configured. Add GEMINI_API_KEY in Vercel Project Settings → Environment Variables, then redeploy.",
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403") || raw.includes("401")) {
    return {
      status: 403,
      message:
        "Server API key authentication failed. Verify GEMINI_API_KEY in your Vercel Environment Variables and redeploy.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("quota") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "Metis is currently rate-limited on the free tier. Wait a few seconds and click Try Again.",
    };
  }
  if (raw.includes("503") || raw.includes("UNAVAILABLE") || raw.includes("overloaded")) {
    return {
      status: 503,
      message:
        "Metis is experiencing a brief spike in demand. Please click Try Again in a moment.",
    };
  }
  return {
    status: 500,
    message: raw.length > 320 ? `${raw.slice(0, 320)}...` : raw,
  };
}

export async function OPTIONS(request) {
  const origin = request.headers.get("origin") || "";
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(origin),
  });
}

/**
 * Dedicated zero-buffering Web Standard streaming endpoint for `/api/chat/stream`.
 *
 * Uses Vercel's native Fetch API `Response(ReadableStream)` (never buffered by
 * legacy Node `(req, res)` adapters), imports ONLY `@google/genai` (zero SQL,
 * SMTP, document, music, or PDF overhead), defaults to `gemini-2.5-flash` with
 * `thinkingBudget: 0`, and logs exact millisecond timestamps for diagnostics.
 */
export async function POST(request) {
  const tStart = Date.now();
  requestCount += 1;
  const reqId = `chat-${tStart.toString(36)}-${requestCount}`;
  const isCold = requestCount === 1;
  const origin = request.headers.get("origin") || "";

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  console.log(
    `[chat/stream] ${reqId} start | ts=${tStart} | cold=${isCold} | module_age_ms=${tStart - MODULE_LOADED_AT} | body_parsed_ms=${Date.now() - tStart}`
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
          // Stream already closed
        }
      };

      // Emit an immediate SSE comment so Vercel Edge opens the chunked stream right away
      pushRaw(": stream-open\n\n");

      try {
        const ai = getAiClient();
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

        const rawContents = [];
        for (const msg of messages) {
          const parts = [];
          if (Array.isArray(msg.attachments)) {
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

        const memoryContext = formatMemoryBlock(memories);
        const liveDateTimeContext = buildCurrentDateTimeContext(clientTimeZone);
        const combinedSystem = [
          METIS_SYSTEM_PROMPT,
          `\n\n${liveDateTimeContext}`,
          memoryContext,
          systemInstruction && String(systemInstruction).trim()
            ? `\n\nUser persona/instructions:\n${String(systemInstruction).trim()}`
            : "",
        ]
          .filter(Boolean)
          .join("");

        const buildConfigForModel = (targetModel, allowSearch, allowUrl) => {
          const cfg = { systemInstruction: combinedSystem };
          const thinkingCfg = buildThinkingConfigForModel(
            targetModel,
            thinkingLevel
          );
          if (thinkingCfg) {
            cfg.thinkingConfig = thinkingCfg;
          }
          const activeTools = [];
          if (allowSearch) activeTools.push({ googleSearch: {} });
          if (allowUrl) activeTools.push({ urlContext: {} });
          if (activeTools.length > 0) {
            cfg.tools = activeTools;
          }
          return cfg;
        };

        const orderedModels = filterFastCandidates(
          requestedModel === "gemini-2.5-flash-lite"
            ? [
                "gemini-2.5-flash-lite",
                "gemini-2.5-flash",
                "gemini-4-hydrogen",
                "gemini-3.1-flash-lite",
              ]
            : [
                "gemini-2.5-flash",
                "gemini-2.5-flash-lite",
                "gemini-4-hydrogen",
                "gemini-3.1-flash-lite",
              ]
        );

        const attempts = orderedModels.map((candidate) => ({
          candidate,
          allowSearch: Boolean(useSearch),
          allowUrl: Boolean(useUrlContext),
        }));
        if (useSearch || useUrlContext) {
          attempts.push(
            { candidate: "gemini-2.5-flash", allowSearch: false, allowUrl: false },
            {
              candidate: "gemini-2.5-flash-lite",
              allowSearch: false,
              allowUrl: false,
            }
          );
        }

        const sourcesMap = new Map();
        let usedModel = orderedModels[0];
        let streamedSuccessfully = false;
        let lastStreamErr;
        let totalChunks = 0;

        for (const attempt of attempts) {
          let yieldedAnyChunk = false;
          const tGeminiReq = Date.now();
          console.log(
            `[chat/stream] ${reqId} gemini_request | +${tGeminiReq - tStart}ms | model=${attempt.candidate} | search=${attempt.allowSearch}`
          );
          try {
            const aiStream = await ai.models.generateContentStream({
              model: attempt.candidate,
              contents: rawContents,
              config: buildConfigForModel(
                attempt.candidate,
                attempt.allowSearch,
                attempt.allowUrl
              ),
            });

            for await (const chunk of aiStream) {
              if (chunk.text) {
                if (!yieldedAnyChunk) {
                  const tFirst = Date.now();
                  console.log(
                    `[chat/stream] ${reqId} gemini_first_chunk | +${tFirst - tStart}ms | gemini_ttfb_ms=${tFirst - tGeminiReq} | model=${attempt.candidate}`
                  );
                }
                yieldedAnyChunk = true;
                totalChunks += 1;
                sendEvent({ type: "chunk", text: chunk.text });
              }
              const groundingChunks =
                chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
              if (Array.isArray(groundingChunks)) {
                for (const gc of groundingChunks) {
                  const web = gc?.web;
                  if (web?.uri && !sourcesMap.has(web.uri)) {
                    sourcesMap.set(web.uri, {
                      title: web.title || web.uri,
                      uri: web.uri,
                    });
                  }
                }
              }
            }

            if (!yieldedAnyChunk) {
              lastStreamErr = new Error(
                "Model returned an empty response. Trying fallback..."
              );
              continue;
            }
            usedModel = attempt.candidate;
            streamedSuccessfully = true;
            break;
          } catch (err) {
            lastStreamErr = err;
            recordModelFailure(attempt.candidate, err);
            console.warn(
              `[chat/stream] ${reqId} model_failed | +${Date.now() - tStart}ms | model=${attempt.candidate} | err=${err instanceof Error ? err.message.slice(0, 140) : String(err)}`
            );
            if (!yieldedAnyChunk && isFailoverError(err)) {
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
        const tDone = Date.now();
        console.log(
          `[chat/stream] ${reqId} done | +${tDone - tStart}ms | chunks=${totalChunks} | model=${usedModel}`
        );
        finish();
      } catch (err) {
        const formatted = formatApiError(err);
        console.error(
          `[chat/stream] ${reqId} error | +${Date.now() - tStart}ms | status=${formatted.status} | msg=${formatted.message}`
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
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Encoding": "none",
      "X-Accel-Buffering": "no",
      ...getCorsHeaders(origin),
    },
  });
}
