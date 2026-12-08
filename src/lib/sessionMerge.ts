import type { ChatMessage, ChatSession } from "../types/metis";

export interface SessionMergeResult {
  mergedSessions: ChatSession[];
  sessionsToSync: ChatSession[];
  preservedActiveSessionId: string | null;
}

function mergeMessages(
  remoteMessages: ChatMessage[],
  localMessages: ChatMessage[]
): { messages: ChatMessage[]; hasLocalAdditions: boolean } {
  const byId = new Map<string, ChatMessage>();
  const remoteIds = new Set<string>();

  for (const msg of remoteMessages) {
    byId.set(msg.id, msg);
    remoteIds.add(msg.id);
  }

  let hasLocalAdditions = false;

  for (const localMsg of localMessages) {
    const existing = byId.get(localMsg.id);
    if (!existing) {
      byId.set(localMsg.id, localMsg);
      hasLocalAdditions = true;
    } else {
      // Preserve in-memory attachment previews/data and any richer local text
      const mergedAttachments = localMsg.attachments?.length
        ? localMsg.attachments
        : existing.attachments;
      const mergedText =
        localMsg.text.length > existing.text.length
          ? localMsg.text
          : existing.text;
      if (mergedText !== existing.text) {
        hasLocalAdditions = true;
      }
      byId.set(localMsg.id, {
        ...existing,
        text: mergedText,
        sources: localMsg.sources?.length ? localMsg.sources : existing.sources,
        attachments: mergedAttachments,
      });
    }
  }

  const messages = Array.from(byId.values()).sort(
    (a, b) => a.createdAt - b.createdAt
  );

  // Also detect if local had messages not in remote even if counts matched
  if (!hasLocalAdditions && localMessages.some((m) => !remoteIds.has(m.id))) {
    hasLocalAdditions = true;
  }

  return { messages, hasLocalAdditions };
}

function isSubstantiveGuestSession(session: ChatSession): boolean {
  return (
    session.messages.length > 0 ||
    session.systemInstruction.trim().length > 0
  );
}

/**
 * Merges current local guest dialogues with remote authenticated account dialogues,
 * guaranteeing zero loss of guest messages, attachments, or active dialogue context.
 */
export function mergeGuestAndRemoteSessions(
  localSessions: ChatSession[],
  remoteSessions: ChatSession[],
  currentActiveSessionId: string
): SessionMergeResult {
  const remoteById = new Map<string, ChatSession>();
  for (const remote of remoteSessions) {
    remoteById.set(remote.id, remote);
  }

  const mergedById = new Map<string, ChatSession>();
  const sessionsToSync: ChatSession[] = [];

  // Start with all remote sessions
  for (const remote of remoteSessions) {
    mergedById.set(remote.id, remote);
  }

  // Merge every substantive local guest session into the map
  for (const local of localSessions) {
    if (!isSubstantiveGuestSession(local)) continue;

    const remote = remoteById.get(local.id);
    if (!remote) {
      mergedById.set(local.id, local);
      if (local.messages.length > 0) {
        sessionsToSync.push(local);
      }
      continue;
    }

    const { messages, hasLocalAdditions } = mergeMessages(
      remote.messages,
      local.messages
    );
    const localIsNewer = local.updatedAt > remote.updatedAt;
    const mergedTitle =
      localIsNewer && local.title && local.title !== "New dialogue"
        ? local.title
        : remote.title && remote.title !== "New dialogue"
          ? remote.title
          : local.title || remote.title;

    const merged: ChatSession = {
      ...remote,
      title: mergedTitle,
      updatedAt: Math.max(remote.updatedAt, local.updatedAt),
      model: localIsNewer ? local.model : remote.model,
      thinkingLevel: localIsNewer ? local.thinkingLevel : remote.thinkingLevel,
      useSearch: localIsNewer ? local.useSearch : remote.useSearch,
      useUrlContext: localIsNewer ? local.useUrlContext : remote.useUrlContext,
      systemInstruction:
        local.systemInstruction.trim() || remote.systemInstruction,
      messages,
    };

    mergedById.set(local.id, merged);
    if (hasLocalAdditions || localIsNewer) {
      sessionsToSync.push(merged);
    }
  }

  const mergedSessions = Array.from(mergedById.values()).sort(
    (a, b) => b.updatedAt - a.updatedAt
  );

  // Preserve the user's active guest dialogue if it has content so transition is seamless
  const activeLocal = localSessions.find(
    (s) => s.id === currentActiveSessionId
  );
  const preservedActiveSessionId =
    activeLocal &&
    isSubstantiveGuestSession(activeLocal) &&
    mergedById.has(activeLocal.id)
      ? activeLocal.id
      : mergedSessions[0]?.id ?? null;

  return {
    mergedSessions,
    sessionsToSync,
    preservedActiveSessionId,
  };
}
