import { CircleAlert, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

export function ErrorBanner({
  children,
  retry,
  disabled = false,
  quiet = false,
}: {
  children: ReactNode;
  retry?: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  return (
    <div
      className={`chat-alert${quiet ? "" : " error-banner"}`}
      role={quiet ? "status" : "alert"}
    >
      <span>
        {!quiet && <CircleAlert size={17} aria-hidden="true" />}
        {children}
      </span>
      {retry && (
        <button
          type="button"
          className="small-button"
          disabled={disabled}
          onClick={retry}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  );
}
