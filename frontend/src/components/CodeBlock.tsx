import { Check, Copy } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { copyText } from "../lib/utils";

export function CodeBlock({
  language,
  children,
}: {
  language?: string;
  children: ReactNode;
}) {
  const pre = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await copyText(pre.current?.textContent?.replace(/\n$/u, "") ?? "");
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }
  return (
    <figure className="code-block">
      <figcaption>
        <span>{language ?? "Text"}</span>
        <button type="button" onClick={() => void copy()}>
          {status === "copied" ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          {status === "copied"
            ? "Copied"
            : status === "failed"
              ? "Copy failed"
              : "Copy code"}
        </button>
      </figcaption>
      <pre ref={pre} tabIndex={0}>
        {children}
      </pre>
    </figure>
  );
}
