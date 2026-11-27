import { useCallback, useEffect, useState } from "react";
import { AuthContext } from "./AuthContextDef";
import {
  signIn as cognitoSignIn,
  signOut as cognitoSignOut,
  completeNewPassword as cognitoCompleteNewPassword,
  refreshSession,
  loadTokens,
  decodeIdToken,
  isTokenExpiringSoon,
} from "./cognito";

export { AuthContext };

export function AuthProvider({ children }) {
  const [user,    setUser]    = useState(null);
  const [tokens,  setTokens]  = useState(null);
  const [loading, setLoading] = useState(true);

  /* ── restore session on mount ── */
  useEffect(() => {
    async function restore() {
      const stored = loadTokens();
      if (!stored) { setLoading(false); return; }

      let active = stored;
      if (isTokenExpiringSoon(stored)) {
        active = await refreshSession();
      }

      if (active) {
        setTokens(active);
        setUser(decodeIdToken(active.IdToken));
      }
      setLoading(false);
    }
    restore();
  }, []);

  /* ── proactive token refresh every 10 minutes ── */
  useEffect(() => {
    if (!tokens) return;
    const id = setInterval(async () => {
      if (isTokenExpiringSoon(tokens)) {
        const refreshed = await refreshSession();
        if (refreshed) {
          setTokens(refreshed);
          setUser(decodeIdToken(refreshed.IdToken));
        } else {
          setTokens(null);
          setUser(null);
        }
      }
    }, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, [tokens]);

  const signIn = useCallback(async (email, password) => {
    const result = await cognitoSignIn(email, password);
    // Challenge: caller must render a new-password form
    if (result.challengeName === "NEW_PASSWORD_REQUIRED") {
      return result; // { challengeName, session, email }
    }
    const { tokens: t } = result;
    setTokens(t);
    setUser(decodeIdToken(t.IdToken));
    return result;
  }, []);

  const completeNewPassword = useCallback(async (session, email, newPassword) => {
    const t = await cognitoCompleteNewPassword(session, email, newPassword);
    setTokens(t);
    setUser(decodeIdToken(t.IdToken));
    return t;
  }, []);

  const signOut = useCallback(async () => {
    await cognitoSignOut();
    setTokens(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, tokens, loading, signIn, completeNewPassword, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
