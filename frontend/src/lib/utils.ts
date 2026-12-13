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

/** Follow the most recent continuation when opening a sibling branch. */
export function branchLeaf(messages: Message[], start: string): string {
  const newest = new Map<string, string>();
  for (const message of messages)
    if (message.parentId) newest.set(message.parentId, message.id);
  const visited = new Set<string>();
  let current = start;
  while (!visited.has(current)) {
    visited.add(current);
    const child = newest.get(current);
    if (!child || visited.has(child)) break;
    current = child;
  }
  return current;
}

export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}
