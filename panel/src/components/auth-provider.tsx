"use client";

import { useState, useEffect, ReactNode } from "react";
import { AuthContext } from "@/lib/auth";
import { get, post } from "@/lib/api";
import type { User } from "@/types";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      get<User>("/api/auth/me")
        .then(setUser)
        .catch(() => localStorage.removeItem("token"))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    const res = await post<{ access_token: string }>("/api/auth/login", {
      email,
      password,
    });
    localStorage.setItem("token", res.access_token);
    const me = await get<User>("/api/auth/me");
    setUser(me);
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
    window.location.href = "/login";
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}
