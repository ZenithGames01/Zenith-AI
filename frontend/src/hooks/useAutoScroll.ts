import { useCallback, useLayoutEffect, useRef, useState } from "react";

export function useAutoScroll(
  conversationId: string | undefined,
  contentStamp: string | number,
) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const jump = useCallback((smooth = false) => {
    const panel = ref.current;
    if (!panel) return;
    stick.current = true;
    panel.scrollTo({
      top: panel.scrollHeight,
      behavior:
        smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "smooth"
          : "instant",
    });
  }, []);

  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    jump();
    const onScroll = () => {
      stick.current =
        panel.scrollHeight - panel.clientHeight - panel.scrollTop < 72;
      setShowJump(!stick.current);
    };
    // Layout changes can come from Markdown loading or the composer resizing.
    const size = new ResizeObserver(() => {
      if (stick.current) jump();
      onScroll();
    });
    size.observe(panel);
    if (panel.firstElementChild) size.observe(panel.firstElementChild);
    panel.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      size.disconnect();
      panel.removeEventListener("scroll", onScroll);
    };
  }, [conversationId, jump]);

  useLayoutEffect(() => {
    if (stick.current) jump();
  }, [contentStamp, jump]);
  return { ref, showJump, jump };
}
