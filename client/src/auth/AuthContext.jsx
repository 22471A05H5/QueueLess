import { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "../utils/api.js";

const AuthContext = createContext(null);
const storageKey = "queueless-token";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(storageKey));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    apiRequest("/auth/me", { token })
      .then((data) => setUser(data.user))
      .catch(() => {
        sessionStorage.removeItem(storageKey);
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  function login(data) {
    sessionStorage.setItem(storageKey, data.token);
    setUser(data.user);
    setToken(data.token);
  }

  function logout() {
    sessionStorage.removeItem(storageKey);
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return context;
}
