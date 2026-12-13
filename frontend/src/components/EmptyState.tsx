import {
  ArrowUpRight,
  BookOpen,
  Code2,
  Lightbulb,
  PenLine,
} from "lucide-react";
import { Logo } from "./Logo";

const ideas = [
  { label: "Learn something", topic: "How do rainbows form?", icon: BookOpen },
  {
    label: "Write a message",
    topic: "Draft a friendly thank-you note.",
    icon: PenLine,
  },
  {
    label: "Explore an idea",
    topic: "Brainstorm a weekend project.",
    icon: Lightbulb,
  },
  {
    label: "Work through code",
    topic: "Show me how Python sets work.",
    icon: Code2,
  },
];

export function EmptyState({ choose }: { choose: (prompt: string) => void }) {
  return (
    <div className="chat-welcome">
      <div className="chat-welcome-mark">
        <Logo size={42} />
      </div>
      <h1>How can I help today?</h1>
      <div className="suggestion-grid" aria-label="Suggested prompts">
        {ideas.map(({ label, topic, icon: Icon }) => (
          <button type="button" key={label} onClick={() => choose(topic)}>
            <Icon size={19} aria-hidden="true" />
            <span>
              <strong>{label}</strong>
              <small>{topic}</small>
            </span>
            <ArrowUpRight
              size={14}
              aria-hidden="true"
              className="suggestion-arrow"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
