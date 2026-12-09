import { expect, test } from "vitest";
import type { Message } from "../src/lib/contracts";
import { activeBranch, branchLeaf } from "../src/lib/utils";

function message(
  id: string,
  parentId: string | null,
  role: Message["role"],
): Message {
  return {
    id,
    parentId,
    role,
    content: id,
    modelId: null,
    modelName: null,
    modelBadge: null,
    tokens: null,
    createdAt: "",
    feedback: null,
  };
}

test("switching a response reveals its own newest continuation", () => {
  const messages = [
    message("question", null, "user"),
    message("reply-a", "question", "assistant"),
    message("follow-up", "reply-a", "user"),
    message("reply-b", "question", "assistant"),
    message("follow-up-response", "follow-up", "assistant"),
  ];
  const conversation = {
    id: "chat",
    title: "Demo",
    pinned: false,
    archived: false,
    createdAt: "",
    updatedAt: "",
  };
  const first = activeBranch({
    conversation,
    messages,
    activeMessageId: branchLeaf(messages, "reply-a"),
  });
  expect(first.map(({ id }) => id)).toEqual([
    "question",
    "reply-a",
    "follow-up",
    "follow-up-response",
  ]);
  const sibling = activeBranch({
    conversation,
    messages,
    activeMessageId: branchLeaf(messages, "reply-b"),
  });
  expect(sibling.map(({ id }) => id)).toEqual(["question", "reply-b"]);
});
