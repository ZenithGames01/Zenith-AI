import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import rehypeSanitize from "rehype-sanitize";
import "katex/dist/katex.min.css";
import { CodeBlock } from "./CodeBlock";

export default function MessageMarkdown({ text }: { text: string }) {
  return (
    <div className="message-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          rehypeSanitize,
          [rehypeKatex, { trust: false, throwOnError: false }],
          [rehypeHighlight, { detect: false }],
        ]}
        components={{
          pre({ node, children }) {
            const code = node?.children.find(
              (child) => child.type === "element" && child.tagName === "code",
            );
            const values =
              code?.type === "element" ? code.properties.className : null;
            const language = Array.isArray(values)
              ? values.find(
                  (value) =>
                    typeof value === "string" && value.startsWith("language-"),
                )
              : null;
            return (
              <CodeBlock
                language={
                  typeof language === "string" ? language.slice(9) : undefined
                }
              >
                {children}
              </CodeBlock>
            );
          },
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          img({ alt }) {
            return alt ? <span>{alt}</span> : null;
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
