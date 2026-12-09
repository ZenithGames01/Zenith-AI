import type { ConversationDetail, Message } from "./contracts";

/** Return the active path in display order, without including sibling branches. */
export function activeBranch(detail: ConversationDetail): Message[] {
  const byId = new Map(detail.messages.map((message) => [message.id, message]));
  const visited = new Set<string>();
  const path: Message[] = [];
  let id = detail.activeMessageId;
  while (id && !visited.has(id)) {
    visited.add(id);
    const message = byId.get(id);
    if (!message) break;
    path.push(message);
    id = message.parentId;
  }
  return path.reverse();
}
