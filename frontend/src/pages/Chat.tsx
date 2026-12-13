import { Navigate, useLocation } from "react-router-dom";
import { ChatWindow } from "../components/ChatWindow";
import { useAuthStore } from "../store/authStore";

export function Chat() {
  const { user, status } = useAuthStore();
  const { pathname } = useLocation();
  if (user) return <ChatWindow key={user.id} />;
  if (status === "idle" || status === "checking")
    return (
      <main id="main-content" className="thread-loading" role="status">
        Opening Zenith Chat…
      </main>
    );
  return <Navigate to="/login" replace state={{ from: pathname }} />;
}
