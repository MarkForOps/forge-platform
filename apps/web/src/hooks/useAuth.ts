import { useState, useEffect } from "react";
import { api } from "../lib/api";
import type { User } from "../lib/types";

/** Hook for reading and managing auth state. */
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    api.me()
      .then(r => setUser(r.data.user))
      .catch(() => setUser(null))
      .finally(() => setIsLoading(false));
  }, []);

  async function signIn(email: string, password: string) {
    const r = await api.signIn(email, password);
    setUser(r.data.user);
  }

  async function signUp(email: string, password: string) {
    const r = await api.signUp(email, password);
    setUser(r.data.user);
  }

  async function signOut() {
    await api.signOut();
    setUser(null);
  }

  return { user, isLoading, signIn, signUp, signOut };
}
