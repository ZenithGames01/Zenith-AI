export const titlePrompt = "Write a short title for the user's conversation. Return only a plain-text title of at most six words.";

export function titleFromText(text: string): string {
  const cleaned = text.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim()
    .replace(/^[\s"'“‘`#*_:-]+|[\s"'”’`#*_.:!?-]+$/gu, "");
  return Array.from(cleaned.split(/\s+/u).slice(0, 6).join(" ")).slice(0, 72).join("").trim();
}
