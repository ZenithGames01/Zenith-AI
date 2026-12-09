import { useEffect, useRef } from "react";

export function useDisclosure() {
  const ref = useRef<HTMLDetailsElement>(null);
  function close(restoreFocus = false) {
    const element = ref.current;
    if (!element) return;
    element.open = false;
    if (restoreFocus) element.querySelector("summary")?.focus();
  }
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !element.contains(event.target))
        element.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && element.open) {
        event.stopPropagation();
        element.open = false;
        element.querySelector("summary")?.focus();
      }
    };
    const toggle = () => {
      if (element.open) window.addEventListener("pointerdown", outside);
      else window.removeEventListener("pointerdown", outside);
    };
    element.addEventListener("toggle", toggle);
    toggle();
    element.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", outside);
      element.removeEventListener("keydown", escape);
      element.removeEventListener("toggle", toggle);
    };
  }, []);
  return { ref, close };
}
