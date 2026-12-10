import { motion, useReducedMotion } from "framer-motion";

export function TypingIndicator({ stopping }: { stopping: boolean }) {
  const reduced = useReducedMotion();
  return (
    <div className="typing-indicator" role="status">
      <span className="sr-only">
        {stopping ? "Stopping reply" : "Preparing reply"}
      </span>
      {[0, 1, 2].map((index) => (
        <motion.span
          key={index}
          aria-hidden="true"
          animate={
            reduced || stopping
              ? undefined
              : { opacity: [0.35, 1, 0.35], y: [0, -3, 0] }
          }
          transition={{
            duration: 1,
            delay: index * 0.16,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}
