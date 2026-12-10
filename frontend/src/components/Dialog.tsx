import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`zenith-dialog${wide ? " dialog-wide" : ""}`}
      aria-labelledby={heading}
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-heading">
          <h2 id={heading}>{title}</h2>
          <button
            className="chat-icon-button"
            type="button"
            aria-label="Close dialog"
            onClick={() => ref.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
