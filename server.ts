import "dotenv/config";
import {
  Behavior,
  GoogleGenAI,
  InteractionStatus,
  Modality,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from "@google/genai";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, type WebSocket } from "ws";
import {
  buildApiRouter,
  METIS_FOUNDER_IDENTITY_PROMPT,
} from "./server/vercelApp.ts";
import { buildAccountRouter } from "./server/accountRouter.ts";
import { buildDocumentRouter } from "./server/documentRouter.ts";
import { buildMusicRouter } from "./server/musicRouter.ts";
import { buildResumeRouter } from "./server/resumeRouter.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

// Dedicated Live API client (v1beta required for BidiGenerateContent)
let cachedLiveKey = "";
let cachedLiveAi: GoogleGenAI | null = null;

function getLiveApiKey(): string {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
}

function getLiveAiClient(): GoogleGenAI {
  const apiKey = getLiveApiKey();
  if (!apiKey) {
    throw new Error(
      "No Gemini API key is configured on the server yet. Add a free GEMINI_API_KEY in Settings > Secrets (no paid plan required)."
    );
  }
  if (!cachedLiveAi || cachedLiveKey !== apiKey) {
    cachedLiveKey = apiKey;
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedLiveAi;
}

const PRESET_TRANSLATE_VOICES = new Set([
  "Kore",
  "Puck",
  "Zephyr",
  "Charon",
  "Fenrir",
  "Aoede",
  "Leda",
  "Orus",
]);

const LIVE_VOICE_TOOLS: FunctionDeclaration[] = [
  {
    name: "save_memory",
    description:
      "Save a durable user preference, project fact, or workflow instruction into the Metis Memory Vault.",
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: "One of: preference, fact, playbook, reflection",
        },
        content: {
          type: Type.STRING,
          description: "Concise memory statement to store for future sessions.",
        },
      },
      required: ["category", "content"],
    },
  },
  {
    name: "handoff_to_studio",
    description:
      "Prepare a creative prompt handoff for Metis Image Studio, Video Studio, or Audio Studio when the user asks to generate media.",
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        studio: {
          type: Type.STRING,
          description: "Target workspace: image, video, or audio",
        },
        title: {
          type: Type.STRING,
          description: "Short title describing the creative concept.",
        },
        prompt: {
          type: Type.STRING,
          description: "Rich, production-ready prompt for that studio.",
        },
      },
      required: ["studio", "title", "prompt"],
    },
  },
  {
    name: "get_current_datetime",
    description:
      "Return the current server UTC date, time, and day of the week when asked about the current date or time.",
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        timezone: {
          type: Type.STRING,
          description: "Optional IANA timezone such as America/New_York or UTC.",
        },
      },
    },
  },
];

function resolveLiveThinkingLevel(level?: string): ThinkingLevel | undefined {
  const norm = String(level || "minimal").toLowerCase();
  if (norm === "low") return ThinkingLevel.LOW;
  if (norm === "medium") return ThinkingLevel.MEDIUM;
  if (norm === "high") return ThinkingLevel.HIGH;
  return undefined; // Fast default omits thinkingConfig
}

function attachLiveWebSocketBridges(httpServer: http.Server): void {
  const translateWss = new WebSocketServer({ noServer: true });
  const voiceWss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    const pathname = new URL(req.url || "/", "http://localhost").pathname;
    if (pathname === "/ws/live-translate") {
      translateWss.handleUpgrade(req, socket, head, (ws) => {
        translateWss.emit("connection", ws, req);
      });
    } else if (pathname === "/ws/live-voice") {
      voiceWss.handleUpgrade(req, socket, head, (ws) => {
        voiceWss.emit("connection", ws, req);
      });
    }
  });

  // 1. Live Speech-to-Speech Translation Bridge (gemini-4-live-translate)
  translateWss.on("connection", (clientWs: WebSocket) => {
    let sessionPromise: Promise<
      Awaited<ReturnType<GoogleGenAI["live"]["connect"]>>
    > | null = null;
    let closed = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const closeSession = () => {
      if (!sessionPromise) return;
      const pending = sessionPromise;
      sessionPromise = null;
      pending
        .then((session) => {
          try {
            session.close();
          } catch {
            // Ignore close errors
          }
        })
        .catch(() => {});
    };

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type?: string;
          targetLanguageCode?: string;
          echoTargetLanguage?: boolean;
          voiceName?: string;
          glossary?: string;
          audio?: string;
        };

        if (msg.type === "start") {
          closeSession();
          if (!getLiveApiKey()) {
            sendJson({
              type: "error",
              message:
                "No Gemini API key is configured on the server yet. Add a free GEMINI_API_KEY in Settings > Secrets (no paid plan required).",
            });
            return;
          }

          const targetLanguageCode = String(
            msg.targetLanguageCode || "es"
          ).trim();
          const echoTargetLanguage = Boolean(msg.echoTargetLanguage);
          const voiceName = String(msg.voiceName || "").trim();
          const glossary = String(msg.glossary || "").trim().slice(0, 320);

          const liveConfig: Record<string, unknown> = {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode,
              echoTargetLanguage,
            },
          };

          if (voiceName && PRESET_TRANSLATE_VOICES.has(voiceName)) {
            liveConfig.speechConfig = {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            };
          }

          if (glossary) {
            liveConfig.systemInstruction = `Translation glossary terms to preserve accurately: ${glossary}`;
          }

          const liveClient = getLiveAiClient();
          sessionPromise = liveClient.live.connect({
            model: "gemini-4-live-translate",
            config: liveConfig as Parameters<
              GoogleGenAI["live"]["connect"]
            >[0]["config"],
            callbacks: {
              onopen: () => {
                if (!closed) {
                  sendJson({ type: "ready", targetLanguageCode });
                }
              },
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  sendJson({
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  sendJson({
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJson({
                      type: "audio",
                      audio: part.inlineData.data,
                    });
                  }
                }
                if (content?.interrupted) {
                  sendJson({ type: "interrupted" });
                }
                if (content?.turnComplete) {
                  sendJson({ type: "turnComplete" });
                }
              },
              onerror: (err: unknown) => {
                const detail =
                  err && typeof err === "object" && "message" in err
                    ? String((err as { message?: unknown }).message)
                    : "Live translation connection error.";
                sendJson({ type: "error", message: detail });
              },
              onclose: (event: unknown) => {
                const reason =
                  event && typeof event === "object" && "reason" in event
                    ? String((event as { reason?: unknown }).reason || "")
                    : "";
                sendJson({ type: "closed", reason });
              },
            },
          });

          try {
            await sessionPromise;
          } catch (err) {
            const detail =
              err instanceof Error
                ? err.message
                : "Unable to open Live Translation session.";
            sendJson({ type: "error", message: detail });
            sessionPromise = null;
          }
          return;
        }

        if (msg.type === "stop") {
          closeSession();
          sendJson({ type: "closed", reason: "Session stopped." });
          return;
        }

        if (msg.audio && sessionPromise) {
          const activePromise = sessionPromise;
          activePromise
            .then((session) => {
              if (!closed && msg.audio) {
                session.sendRealtimeInput({
                  audio: {
                    data: msg.audio,
                    mimeType: "audio/pcm;rate=16000",
                  },
                });
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        sendJson({
          type: "error",
          message:
            err instanceof Error
              ? err.message
              : "Invalid live translation message.",
        });
      }
    });

    clientWs.on("close", () => {
      closed = true;
      closeSession();
    });
  });

  // 2. Advanced Live Voice & Vision Conversation Bridge (gemini-4-live)
  voiceWss.on("connection", (clientWs: WebSocket) => {
    let sessionPromise: Promise<
      Awaited<ReturnType<GoogleGenAI["live"]["connect"]>>
    > | null = null;
    let closed = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const closeSession = () => {
      if (!sessionPromise) return;
      const pending = sessionPromise;
      sessionPromise = null;
      pending
        .then((session) => {
          try {
            session.close();
          } catch {
            // Ignore close errors
          }
        })
        .catch(() => {});
    };

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type?: string;
          voiceName?: string;
          thinkingLevel?: string;
          systemInstruction?: string;
          clientTimeZone?: string;
          proactiveVision?: boolean;
          enableTools?: boolean;
          audio?: string;
          video?: string;
          text?: string;
        };

        const buildLiveDateTimeLine = (tz?: string) => {
          const now = new Date();
          const cleanTz = typeof tz === "string" ? tz.trim() : "";
          let formatted = "";
          if (cleanTz) {
            try {
              formatted = new Intl.DateTimeFormat("en-US", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
                timeZone: cleanTz,
                timeZoneName: "short",
              }).format(now);
            } catch {
              formatted = "";
            }
          }
          if (!formatted) {
            formatted = new Intl.DateTimeFormat("en-US", {
              weekday: "long",
              year: "numeric",
              month: "long",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              timeZone: "UTC",
              timeZoneName: "short",
            }).format(now);
          }
          return `Current date and time: ${formatted}. Always use this as the authoritative reference for "today", "now", and the current year.`;
        };

        if (msg.type === "start") {
          closeSession();
          if (!getLiveApiKey()) {
            sendJson({
              type: "error",
              message:
                "No Gemini API key is configured on the server yet. Add a free GEMINI_API_KEY in Settings > Secrets (no paid plan required).",
            });
            return;
          }

          const voiceName = String(msg.voiceName || "Zephyr").trim() || "Zephyr";
          const thinkingLevel = resolveLiveThinkingLevel(msg.thinkingLevel);
          const enableTools = msg.enableTools !== false;
          const proactiveVision = Boolean(msg.proactiveVision);
          const systemInstruction = String(msg.systemInstruction || "").trim();

          const baseInstruction =
            systemInstruction ||
            "You are Metis, an intelligent, warm, natural-sounding multimodal voice partner. Keep spoken responses crisp, clear, and conversational unless asked to go deep.";
          const liveDateTimeLine = buildLiveDateTimeLine(msg.clientTimeZone);

          const liveConfig: Record<string, unknown> = {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: `${baseInstruction}\n\n${METIS_FOUNDER_IDENTITY_PROMPT}\n\n${liveDateTimeLine}`,
          };

          if (thinkingLevel) {
            liveConfig.thinkingConfig = { thinkingLevel };
          }

          if (enableTools) {
            liveConfig.tools = [{ functionDeclarations: LIVE_VOICE_TOOLS }];
          }

          if (proactiveVision) {
            liveConfig.proactivity = {
              proactiveAudio: true,
              proactiveVideo: true,
            };
          }

          const liveClient = getLiveAiClient();
          sessionPromise = liveClient.live.connect({
            model: "gemini-4-live",
            config: liveConfig as Parameters<
              GoogleGenAI["live"]["connect"]
            >[0]["config"],
            callbacks: {
              onopen: () => {
                if (!closed) {
                  sendJson({
                    type: "ready",
                    voiceName,
                    thinkingLevel: msg.thinkingLevel || "minimal",
                  });
                }
              },
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
                const content = message.serverContent;

                if (content?.inputTranscription?.text) {
                  sendJson({
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  sendJson({
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJson({
                      type: "audio",
                      audio: part.inlineData.data,
                    });
                  }
                }

                if (content?.interrupted) {
                  sendJson({ type: "interrupted" });
                }
                if (content?.turnComplete) {
                  sendJson({ type: "turnComplete" });
                }

                const interactionStatus = content?.interactionStatus;
                if (interactionStatus === InteractionStatus.IN_PROGRESS) {
                  sendJson({
                    type: "interactionStatus",
                    status: "IN_PROGRESS",
                  });
                } else if (interactionStatus === InteractionStatus.IDLE) {
                  sendJson({ type: "interactionStatus", status: "IDLE" });
                }

                // Handle non-blocking function calls cleanly
                const functionCalls = message.toolCall?.functionCalls ?? [];
                if (functionCalls.length > 0 && sessionPromise) {
                  const activePromise = sessionPromise;
                  const responses = functionCalls.map((call) => {
                    const args = (call.args || {}) as Record<string, unknown>;
                    if (call.name === "save_memory") {
                      const rawCat = String(args.category || "fact").toLowerCase();
                      const category = [
                        "preference",
                        "playbook",
                        "fact",
                        "reflection",
                      ].includes(rawCat)
                        ? rawCat
                        : "fact";
                      const memContent = String(args.content || "").trim();
                      sendJson({
                        type: "toolEvent",
                        tool: "save_memory",
                        category,
                        content: memContent,
                      });
                      return {
                        id: call.id,
                        name: call.name,
                        response: {
                          saved: true,
                          category,
                          content: memContent,
                        },
                      };
                    }

                    if (call.name === "handoff_to_studio") {
                      const rawStudio = String(
                        args.studio || "image"
                      ).toLowerCase();
                      const studio = ["image", "video", "audio"].includes(
                        rawStudio
                      )
                        ? rawStudio
                        : "image";
                      const title = String(args.title || "Creative Concept");
                      const prompt = String(args.prompt || "");
                      sendJson({
                        type: "toolEvent",
                        tool: "handoff_to_studio",
                        studio,
                        title,
                        prompt,
                      });
                      return {
                        id: call.id,
                        name: call.name,
                        response: {
                          queued: true,
                          studio,
                          title,
                        },
                      };
                    }

                    if (call.name === "get_current_datetime") {
                      const tz = String(args.timezone || "UTC");
                      let formatted: string;
                      try {
                        formatted = new Intl.DateTimeFormat("en-US", {
                          timeZone: tz,
                          dateStyle: "full",
                          timeStyle: "long",
                        }).format(new Date());
                      } catch {
                        formatted = new Date().toUTCString();
                      }
                      sendJson({
                        type: "toolEvent",
                        tool: "get_current_datetime",
                        result: formatted,
                      });
                      return {
                        id: call.id,
                        name: call.name,
                        response: {
                          iso: new Date().toISOString(),
                          formatted,
                          timezone: tz,
                        },
                      };
                    }

                    return {
                      id: call.id,
                      name: call.name,
                      response: { ok: true },
                    };
                  });

                  activePromise
                    .then((session) => {
                      if (!closed) {
                        session.sendToolResponse({
                          functionResponses: responses,
                        });
                      }
                    })
                    .catch(() => {});
                }
              },
              onerror: (err: unknown) => {
                const detail =
                  err && typeof err === "object" && "message" in err
                    ? String((err as { message?: unknown }).message)
                    : "Live voice connection error.";
                sendJson({ type: "error", message: detail });
              },
              onclose: (event: unknown) => {
                const reason =
                  event && typeof event === "object" && "reason" in event
                    ? String((event as { reason?: unknown }).reason || "")
                    : "";
                sendJson({ type: "closed", reason });
              },
            },
          });

          try {
            await sessionPromise;
          } catch (err) {
            const detail =
              err instanceof Error
                ? err.message
                : "Unable to connect to gemini-4-live.";
            sendJson({ type: "error", message: detail });
            sessionPromise = null;
          }
          return;
        }

        if (msg.type === "context_update" && msg.systemInstruction && sessionPromise) {
          const activePromise = sessionPromise;
          const liveDateTimeLine = buildLiveDateTimeLine(msg.clientTimeZone);
          activePromise
            .then((session) => {
              if (!closed && msg.systemInstruction) {
                session.sendContextUpdate({
                  systemInstruction: `${msg.systemInstruction}\n\n${METIS_FOUNDER_IDENTITY_PROMPT}\n\n${liveDateTimeLine}`,
                });
                sendJson({ type: "contextUpdated" });
              }
            })
            .catch(() => {});
          return;
        }

        if (msg.type === "stop") {
          closeSession();
          sendJson({ type: "closed", reason: "Session ended." });
          return;
        }

        if (msg.audio && sessionPromise) {
          const activePromise = sessionPromise;
          activePromise
            .then((session) => {
              if (!closed && msg.audio) {
                session.sendRealtimeInput({
                  audio: {
                    data: msg.audio,
                    mimeType: "audio/pcm;rate=16000",
                  },
                });
              }
            })
            .catch(() => {});
        } else if (msg.video && sessionPromise) {
          const activePromise = sessionPromise;
          activePromise
            .then((session) => {
              if (!closed && msg.video) {
                session.sendRealtimeInput({
                  video: {
                    data: msg.video,
                    mimeType: "image/jpeg",
                  },
                });
              }
            })
            .catch(() => {});
        } else if (msg.text && sessionPromise) {
          const activePromise = sessionPromise;
          activePromise
            .then((session) => {
              if (!closed && msg.text) {
                session.sendRealtimeInput({
                  text: msg.text,
                });
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        sendJson({
          type: "error",
          message:
            err instanceof Error ? err.message : "Invalid live voice message.",
        });
      }
    });

    clientWs.on("close", () => {
      closed = true;
      closeSession();
    });
  });
}

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: "60mb" }));
  app.use(express.urlencoded({ extended: true, limit: "60mb" }));

  // Global CORS for Capacitor Android/iOS WebView (https://localhost, capacitor://localhost) and deployed web origins
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (/^https?:\/\/localhost(:\d+)?$/i.test(origin) ||
        /^capacitor:\/\/localhost$/i.test(origin) ||
        /^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
        (process.env.ALLOWED_ORIGIN && origin === process.env.ALLOWED_ORIGIN))
    ) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS"
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-Requested-With"
      );
      res.setHeader(
        "Access-Control-Expose-Headers",
        "Content-Disposition, Content-Length, Content-Type, X-Metis-Validated, X-Metis-Sha256"
      );
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use("/api/documents", buildDocumentRouter());
  app.use("/api/music", buildMusicRouter());
  app.use("/api/resume", buildResumeRouter());
  app.use("/api", buildAccountRouter());
  app.use("/api", buildApiRouter());

  // Serve the compiled Android APK with the proper package-archive MIME type
  const resolveApkPath = () => {
    const candidates = [
      path.resolve(__dirname, "public/downloads/metis-android.apk"),
      path.resolve(__dirname, "dist/downloads/metis-android.apk"),
    ];
    return candidates.find((p) => fs.existsSync(p)) || null;
  };

  app.head("/downloads/metis-android.apk", (_req, res) => {
    const apkPath = resolveApkPath();
    if (!apkPath) {
      res.status(404).end();
      return;
    }
    const stat = fs.statSync(apkPath);
    res.setHeader("Content-Type", "application/vnd.android.package-archive");
    res.setHeader("Content-Length", String(stat.size));
    res.setHeader("Content-Disposition", 'attachment; filename="Metis-v1.0.apk"');
    res.status(200).end();
  });

  app.get("/downloads/metis-android.apk", (_req, res) => {
    const apkPath = resolveApkPath();
    if (!apkPath) {
      res.status(404).json({ error: "Android APK file is not built yet." });
      return;
    }
    res.setHeader("Content-Type", "application/vnd.android.package-archive");
    res.setHeader("Content-Disposition", 'attachment; filename="Metis-v1.0.apk"');
    res.sendFile(apkPath);
  });

  // Attach real-time Live Translate and Live Voice WebSocket bridges
  attachLiveWebSocketBridges(httpServer);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const disableHmr = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: {
          server: httpServer,
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Metis server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error("Failed to start Metis server:", err);
    process.exit(1);
  });
}
