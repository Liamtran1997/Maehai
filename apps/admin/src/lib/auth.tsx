import { Perm } from "@maehai/api-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { KEY } from "./queries";
import { api, unwrap, type Me } from "./api";
import { onSessionEnded } from "./session";

type AuthCtx = {
  user: Me | null;
  loading: boolean;
  /** Was signed in, but the server no longer knows this browser. `user` stays, so the page and its forms stay too. */
  expired: boolean;
  /** UI convenience only: the server checks every request. */
  can: (permission: Perm) => boolean;
  login: (u: string, p: string, code?: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [expired, setExpired] = useState(false);
  const signedIn = () => qc.getQueryData<Me | null>([KEY.me]) ?? null;
  useEffect(() => onSessionEnded(() => { if (signedIn()) setExpired(true); }));
  const me = useQuery({
    queryKey: [KEY.me],
    retry: false,
    queryFn: async (): Promise<Me | null> => {
      const res = await api.GET("/api/auth/me");
      if (res.response.status === 401) {
        const was = signedIn();
        if (was) setExpired(true);
        return was;
      }
      return unwrap(res);
    },
  });
  const user = me.data ?? null;

  const value: AuthCtx = {
    user,
    loading: me.isLoading,
    expired,
    can: (p) => !!user?.permissions.includes(p),
    async login(username, password, code = "") {
      await api.GET("/api/auth/csrf"); // sets the csrftoken cookie
      const res = await api.POST("/api/auth/login", { body: { username, password, code } });
      qc.setQueryData([KEY.me], unwrap(res));
      setExpired(false);
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== KEY.me });
    },
    async logout() {
      await api.POST("/api/auth/logout").catch(() => null);   // even if the request fails, this browser must forget the session
      // Order matters: tell the "me" query first so the UI redirects to login, then drop everything else.
      // (qc.clear() would detach the live "me" query and leave the old screen showing.)
      qc.setQueryData([KEY.me], null);
      setExpired(false);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== KEY.me });
    },
    async changePassword(current_password, new_password) {
      const res = await api.POST("/api/auth/change-password", { body: { current_password, new_password } });
      qc.setQueryData([KEY.me], unwrap(res));
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
