export type StudioTab =
  | "dialogue"
  | "resume"
  | "music"
  | "documents"
  | "medical"
  | "voice"
  | "agent"
  | "research"
  | "search"
  | "translate"
  | "image"
  | "image-editor"
  | "video"
  | "audio"
  | "analyze";

export type TextModelId =
  | "gemini-4-hydrogen"
  | "gemini-3.1-flash-lite"
  | "gemini-4-neon"
  | "gemini-4-carbon";

export type ThinkingDepth = "auto" | "low" | "medium" | "high" | "xhigh";

export type MemoryCategory = "preference" | "playbook" | "fact" | "reflection";

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  source: "auto-learned" | "user-taught" | "agent-tool";
  reinforcements: number;
  createdAt: number;
  updatedAt: number;
}

export interface AgentTaskItem {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "done";
}

export interface AgentTraceStep {
  id: string;
  kind: "thought" | "tool" | "plan" | "memory" | "reflection";
  title: string;
  detail?: string;
  toolName?: string;
  result?: string;
  timestamp: number;
}

export interface AgentMediaHandoff {
  studio: "image" | "video" | "audio";
  title: string;
  prompt: string;
}

export interface AgentRunRecord {
  id: string;
  goal: string;
  status: "running" | "completed" | "error";
  createdAt: number;
  plan: AgentTaskItem[];
  steps: AgentTraceStep[];
  finalOutput: string;
  sources: GroundingSource[];
  handoffs: AgentMediaHandoff[];
  learnedMemories: Array<{ category: MemoryCategory; content: string }>;
  reflectionSummary?: string;
  error?: string;
}

export interface MediaAttachment {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 without data: prefix
  previewUrl?: string;
  size: number;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  createdAt: number;
  model?: string;
  attachments?: MediaAttachment[];
  sources?: GroundingSource[];
  error?: string;
  needsPaidKey?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  model: TextModelId;
  thinkingLevel: ThinkingDepth;
  useSearch: boolean;
  useUrlContext: boolean;
  systemInstruction: string;
  messages: ChatMessage[];
}

export interface GeneratedAsset {
  id: string;
  kind: "image" | "video" | "audio";
  title: string;
  prompt: string;
  dataUrl: string;
  mimeType: string;
  model: string;
  createdAt: number;
  meta: string;
  interactionId?: string;
  lyrics?: string;
}

export interface StudioVisual {
  title: string;
  subtitle: string;
  prompt: string;
  imageUrl: string;
  targetTab: StudioTab;
}

export const CURATED_STUDIO_VISUALS: StudioVisual[] = [
  {
    title: "Architectural Light Study",
    subtitle: "Image Studio · 16:9 Editorial",
    prompt:
      "Minimalist architectural photography of sunlit dark monolithic concrete interior with a slender warm amber-gold skylight beam cutting across textured slate walls, Leica 35mm.",
    imageUrl: "/src/assets/images/metis_editorial_architecture_1796396107044.jpg",
    targetTab: "image",
  },
  {
    title: "Obsidian & Brass Acoustics",
    subtitle: "Audio & Music · Spatial Craft",
    prompt:
      "Compose an atmospheric chamber acoustic piece with warm resonant brass swells, delicate plucked obsidian strings, and spacious reverb at 78 BPM.",
    imageUrl: "/src/assets/images/metis_kinetic_sculpture_1796396108707.jpg",
    targetTab: "audio",
  },
  {
    title: "Twilight Basalt Horizon",
    subtitle: "Video Studio · 16:9 Motion",
    prompt:
      "Slow cinematic aerial glide over dark volcanic basalt cliffs at twilight as coastal mist drifts through a warm amber lighthouse beam.",
    imageUrl: "/src/assets/images/metis_cinema_still_1796396106625.jpg",
    targetTab: "video",
  },
];
