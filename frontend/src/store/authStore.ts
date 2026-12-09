import { create } from "zustand";
import { api } from "../lib/api";
import type { User } from "../lib/contracts";
import { ApiError, readError } from "../lib/errors";

type Login = Parameters<typeof api.auth.login>[0];
type Registration = Parameters<typeof api.auth.register>[0];
type AuthState = {
  user: User | null;
  status: "idle" | "checking" | "signed-in" | "signed-out" | "unavailable";
  error: string | null;
  check: () => Promise<void>;
  login: (input: Login) => Promise<User>;
  register: (input: Registration) => Promise<User>;
  logout: () => Promise<void>;
};

export const useAuthStore = create<AuthState>((set, get) => {
  let operation = 0;

  async function authenticate(fn: () => Promise<User>) {
    const current = ++operation;
    set({ status: "checking", error: null });
    try {
      const user = await fn();
      if (current === operation)
        set({ user, status: "signed-in", error: null });
      return user;
    } catch (error) {
      if (current === operation)
        set({
          status: get().user ? "signed-in" : "signed-out",
          error: readError(error),
        });
      throw error;
    }
  }

  return {
    user: null,
    status: "idle",
    error: null,
    async check() {
      if (get().status === "checking") return;
      const current = ++operation;
      set({ status: "checking", error: null });
      try {
        const user = await api.auth.me();
        if (current === operation)
          set({ user, status: "signed-in", error: null });
      } catch (error) {
        if (current !== operation) return;
        if (error instanceof ApiError && error.status === 401)
          set({ user: null, status: "signed-out" });
        else
          set({ user: null, status: "unavailable", error: readError(error) });
      }
    },
    login: (input) => authenticate(() => api.auth.login(input)),
    register: (input) => authenticate(() => api.auth.register(input)),
    async logout() {
      const current = ++operation;
      set({ status: "checking", error: null });
      try {
        await api.auth.logout();
        if (current === operation)
          set({ user: null, status: "signed-out", error: null });
      } catch (error) {
        if (current === operation)
          set({
            status: get().user ? "signed-in" : "unavailable",
            error: readError(error),
          });
        throw error;
      }
    },
  };
});
