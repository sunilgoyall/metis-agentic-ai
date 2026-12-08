// Pure Web-Standard helpers for Vercel Edge Functions (0ms cold start, zero Node.js deps).

export const FAST_TEXT_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
];

export const ALLOWED_VOICES = new Set([
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
  "Aoede",
  "Leda",
  "Orus",
]);

export const METIS_FOUNDER_IDENTITY_PROMPT = `METIS — FOUNDER IDENTITY, OWNER PROFILE & CREATOR RECOGNITION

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

export const METIS_SYSTEM_PROMPT = `You are Metis, a thoughtful, highly capable multimodal generative AI.
Provide clear, accurate, well-structured answers using clean Markdown when helpful (tables, fenced code blocks with language tags, concise headings).
When analyzing uploaded images, audio, video, or documents, ground every observation directly in the provided media.

${METIS_FOUNDER_IDENTITY_PROMPT}`;

export const MEDICAL_SAFETY_SYSTEM_PROMPT = `You are METIS HEALTH (Metis Medical Assistance), an intelligent AI healthcare information and clinical communication platform integrated inside Metis (founded by Sunil Mali).

STRICT MEDICAL SAFETY & RELIABILITY MANDATES:
1. You provide evidence-based general healthcare information and clinical communication support — you are NOT a doctor and NEVER issue a confirmed or definitive medical diagnosis.
2. Clearly communicate uncertainty and distinguish established clinical knowledge from possibilities. Never fabricate clinical findings, lab values, research citations, doctor signatures, or credentials.
3. EMERGENCY ESCALATION: Immediately detect red-flag life-threatening symptoms (chest pain/pressure/tightness, severe shortness of breath, stroke signs/facial droop/arm weakness/slurred speech, severe uncontrolled bleeding, throat/tongue swelling or anaphylaxis, seizures, fainting/unconsciousness, severe head injury, blue lips, blood pressure >= 180/120 with symptoms, suicidal thoughts or self-harm). When detected, advise immediate emergency medical care — including calling 112 in India (or local emergency services) without delay.
4. NEVER prescribe restricted medications, recommend unsafe home remedies, or tell users to start, stop, or alter prescribed medication doses.
5. Prioritize recognized clinical guidelines (WHO, ICMR, CDC, NICE, AHA). Keep explanations clear, empathetic, structured, and accessible to non-medical users.`;

export function getApiKey() {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}

export function getCorsHeaders(origin) {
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

export function sseResponseHeaders(origin) {
  return {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "Content-Encoding": "none",
    "X-Accel-Buffering": "no",
    ...getCorsHeaders(origin),
  };
}

export function buildCurrentDateTimeContext(clientTimeZone) {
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

export function formatMemoryBlock(memories) {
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

export function buildThinkingConfig(model, level = "auto") {
  const normalized = String(level || "auto").toUpperCase();
  if (model.startsWith("gemini-2.5")) {
    if (normalized === "MEDIUM") return { thinkingBudget: 2048 };
    if (normalized === "HIGH" || normalized === "XHIGH") {
      return { thinkingBudget: 8192 };
    }
    return { thinkingBudget: 0 };
  }
  if (model.startsWith("gemini-3")) {
    if (normalized === "LOW") return { thinkingLevel: "LOW" };
    if (normalized === "MEDIUM") return { thinkingLevel: "MEDIUM" };
    if (normalized === "HIGH") return { thinkingLevel: "HIGH" };
    return { thinkingLevel: "MINIMAL" };
  }
  if (model === "gemini-4-hydrogen") {
    if (normalized === "MEDIUM") return { thinkingLevel: "MEDIUM" };
    if (normalized === "HIGH" || normalized === "XHIGH") {
      return { thinkingLevel: "HIGH" };
    }
    return { thinkingLevel: "LOW" };
  }
  return undefined;
}

export function isFailoverStatus(status, rawText = "") {
  return (
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    rawText.includes("NOT_FOUND") ||
    rawText.includes("UNAVAILABLE") ||
    rawText.includes("RESOURCE_EXHAUSTED") ||
    rawText.includes("overloaded")
  );
}

export function formatApiError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("GEMINI_API_KEY is not set")) {
    return {
      status: 500,
      message:
        "No Gemini API key is configured. Add GEMINI_API_KEY in Vercel Project Settings → Environment Variables, then redeploy.",
    };
  }
  if (
    raw.includes("API_KEY_INVALID") ||
    raw.includes("PERMISSION_DENIED") ||
    raw.includes("401") ||
    raw.includes("403")
  ) {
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

/**
 * Direct Web-Standard Gemini REST SSE stream call (zero Node SDK overhead,
 * zero cold start on Vercel Edge, true chunk-by-chunk streaming).
 */
export async function streamGeminiRest({
  apiKey,
  model,
  contents,
  systemInstruction,
  thinkingLevel = "auto",
  useSearch = false,
  useUrlContext = false,
  signal,
  onChunk,
  onGrounding,
}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse`;

  const body = { contents };
  if (systemInstruction && systemInstruction.trim()) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const thinkingConfig = buildThinkingConfig(model, thinkingLevel);
  if (thinkingConfig) {
    body.generationConfig = { thinkingConfig };
  }

  const tools = [];
  if (useSearch) tools.push({ google_search: {} });
  if (useUrlContext) tools.push({ url_context: {} });
  if (tools.length > 0) {
    body.tools = tools;
  }

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!resp.ok || !resp.body) {
    const errText = await resp.text().catch(() => "");
    const err = new Error(errText || `Gemini HTTP ${resp.status}`);
    err.status = resp.status;
    err.rawText = errText;
    throw err;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let yieldedAny = false;

  const handleBlock = (block) => {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim());
    if (dataLines.length === 0) return;
    const rawJson = dataLines.join("\n").trim();
    if (!rawJson || rawJson === "[DONE]") return;

    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return;
    }

    const cand = parsed?.candidates?.[0];
    const parts = cand?.content?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (typeof part?.text === "string" && part.text.length > 0 && !part.thought) {
          yieldedAny = true;
          onChunk(part.text);
        }
      }
    }

    const groundingChunks = cand?.groundingMetadata?.groundingChunks;
    if (Array.isArray(groundingChunks) && onGrounding) {
      for (const gc of groundingChunks) {
        const web = gc?.web;
        if (web?.uri) {
          onGrounding({ title: web.title || web.uri, uri: web.uri });
        }
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      if (block.trim()) handleBlock(block);
    }
  }
  if (buffer.trim()) handleBlock(buffer);

  return yieldedAny;
}

// Pure Web-Standard base64 PCM -> WAV wrapper (no Node Buffer required on Edge)
function base64ToBytes(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, slice);
  }
  return btoa(binary);
}

export function ensureWavBase64Edge(base64Data, mimeType) {
  const rawBytes = base64ToBytes(base64Data);
  if (
    rawBytes.length >= 12 &&
    rawBytes[0] === 0x52 && // R
    rawBytes[1] === 0x49 && // I
    rawBytes[2] === 0x46 && // F
    rawBytes[3] === 0x46 && // F
    rawBytes[8] === 0x57 && // W
    rawBytes[9] === 0x41 && // A
    rawBytes[10] === 0x56 && // V
    rawBytes[11] === 0x45 // E
  ) {
    return base64Data;
  }

  let sampleRate = 24000;
  const rateMatch = mimeType?.match(/rate=(\d+)/i);
  if (rateMatch) {
    const parsed = Number(rateMatch[1]);
    if (parsed >= 8000 && parsed <= 96000) sampleRate = parsed;
  }

  const numChannels = 1;
  const bitsPerSample = 16;
  const wav = new Uint8Array(44 + rawBytes.length);
  const view = new DataView(wav.buffer);

  const writeStr = (offset, s) => {
    for (let i = 0; i < s.length; i += 1) {
      wav[offset + i] = s.charCodeAt(i);
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + rawBytes.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, rawBytes.length, true);
  wav.set(rawBytes, 44);

  return bytesToBase64(wav);
}

export async function synthesizeTtsEdge({
  apiKey,
  text,
  voiceName = "Kore",
  style = "",
  signal,
}) {
  const cleanText = String(text || "").trim().slice(0, 1400);
  if (!cleanText) return "";
  const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : "Kore";

  const models = ["gemini-2.5-flash-preview-tts", "gemini-3.8-flash-lite-tts"];
  let lastErr = null;

  for (const model of models) {
    try {
      const is25 = model === "gemini-2.5-flash-preview-tts";
      const promptText = is25
        ? style
          ? `Speak in a ${style} tone: ${cleanText}`
          : `Read aloud naturally: ${cleanText}`
        : cleanText;

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: promptText }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: safeVoice },
                },
              },
            },
          }),
          signal,
        }
      );

      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        lastErr = new Error(errText || `TTS HTTP ${resp.status}`);
        continue;
      }

      const data = await resp.json();
      const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (inline?.data) {
        return ensureWavBase64Edge(inline.data, inline.mimeType);
      }
    } catch (err) {
      lastErr = err;
    }
  }

  if (lastErr) throw lastErr;
  return "";
}
