import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  email: text("email").notNull().unique(),
  username: text("username"),
  displayName: text("display_name").notNull().default(""),
  passwordHash: text("password_hash"),
  authProvider: text("auth_provider").notNull().default("email"),
  emailVerified: boolean("email_verified").notNull().default(false),
  onboardingComplete: boolean("onboarding_complete").notNull().default(false),
  roleTitle: text("role_title").notNull().default(""),
  bio: text("bio").notNull().default(""),
  preferredTheme: text("preferred_theme").notNull().default("dark"),
  preferredModel: text("preferred_model").notNull().default("gemini-3.1-flash-lite"),
  lastLoginAt: timestamp("last_login_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [uniqueIndex("users_username_unique_idx").on(table.username)]);

export const chatSessions = pgTable("chat_sessions", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  title: text("title").notNull().default("New dialogue"),
  model: text("model").notNull().default("gemini-3.1-flash-lite"),
  thinkingLevel: text("thinking_level").notNull().default("auto"),
  useSearch: boolean("use_search").notNull().default(false),
  useUrlContext: boolean("use_url_context").notNull().default(false),
  systemInstruction: text("system_instruction").notNull().default(""),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const chatMessages = pgTable("chat_messages", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .references(() => chatSessions.id, { onDelete: "cascade" })
    .notNull(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  role: text("role").notNull(),
  content: text("content").notNull().default(""),
  model: text("model"),
  sourcesJson: jsonb("sources_json").$type<Array<{ title: string; uri: string }>>(),
  attachmentsMetaJson: jsonb("attachments_meta_json").$type<
    Array<{ id: string; name: string; mimeType: string; size: number }>
  >(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
});

export const userMemories = pgTable("user_memories", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  category: text("category").notNull().default("fact"),
  content: text("content").notNull(),
  source: text("source").notNull().default("user-taught"),
  reinforcements: integer("reinforcements").notNull().default(1),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
});

export const userWorkspaceItems = pgTable("user_workspace_items", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  workspace: text("workspace").notNull(),
  title: text("title").notNull().default(""),
  payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull(),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const emailOtpCodes = pgTable("email_otp_codes", {
  email: text("email").primaryKey(),
  purpose: text("purpose").notNull().default("login"),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAtMs: bigint("expires_at_ms", { mode: "number" }).notNull(),
  lastSentAtMs: bigint("last_sent_at_ms", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  chatSessions: many(chatSessions),
  chatMessages: many(chatMessages),
  memories: many(userMemories),
  workspaceItems: many(userWorkspaceItems),
}));

export const chatSessionsRelations = relations(chatSessions, ({ one, many }) => ({
  user: one(users, {
    fields: [chatSessions.userId],
    references: [users.id],
  }),
  messages: many(chatMessages),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  session: one(chatSessions, {
    fields: [chatMessages.sessionId],
    references: [chatSessions.id],
  }),
  user: one(users, {
    fields: [chatMessages.userId],
    references: [users.id],
  }),
}));

export const userMemoriesRelations = relations(userMemories, ({ one }) => ({
  user: one(users, {
    fields: [userMemories.userId],
    references: [users.id],
  }),
}));

export const userWorkspaceItemsRelations = relations(userWorkspaceItems, ({ one }) => ({
  user: one(users, {
    fields: [userWorkspaceItems.userId],
    references: [users.id],
  }),
}));
