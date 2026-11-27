import { useState } from "react";
import { useAuth } from "../auth/useAuth";
import { friendlyError } from "../auth/cognito";

export default function LoginPage() {
  const { signIn, completeNewPassword } = useAuth();

  // ── sign-in state ──────────────────────────────────────────────────────────
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  // ── new-password challenge state ───────────────────────────────────────────
  const [challenge,    setChallenge]    = useState(null); // { session, email }
  const [newPassword,  setNewPassword]  = useState("");
  const [confirmPass,  setConfirmPass]  = useState("");
  const [showNewPass,  setShowNewPass]  = useState(false);

  // ── shared ─────────────────────────────────────────────────────────────────
  const [error,   setError]   = useState("");
  const [loading, setLoading] = useState(false);

  // ── handlers ───────────────────────────────────────────────────────────────

  async function handleSignIn(e) {
    e.preventDefault();
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    setLoading(true); setError("");
    try {
      const result = await signIn(email.trim(), password);
      if (result.challengeName === "NEW_PASSWORD_REQUIRED") {
        setChallenge({ session: result.session, email: result.email });
      }
      // success: AuthContext sets user/tokens, App re-renders past login gate
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleNewPassword(e) {
    e.preventDefault();
    if (!newPassword) { setError("Enter a new password."); return; }
    if (newPassword !== confirmPass) { setError("Passwords do not match."); return; }
    if (newPassword.length < 8) { setError("Password must be at least 8 characters."); return; }
    setLoading(true); setError("");
    try {
      await completeNewPassword(challenge.session, challenge.email, newPassword);
      // AuthContext sets user/tokens; App renders dashboard
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  // ── render ─────────────────────────────────────────────────────────────────

  return (
    <div className="login-page">
      <div className="login-card">
        {/* logo */}
        <div className="login-logo">
          <div className="login-logo-icon">RC</div>
          <div>
            <div className="login-logo-name">RealityCheck</div>
            <div className="login-logo-sub">Software Health &amp; Risk Intelligence</div>
          </div>
        </div>

        {challenge ? (
          /* ── new password form ── */
          <>
            <h1 className="login-heading">Set a new password</h1>
            <p className="login-subheading">
              Your account requires a permanent password before you can continue.
            </p>

            <form className="login-form" onSubmit={handleNewPassword} noValidate>
              <div className="login-field">
                <label className="login-label" htmlFor="login-new-pass">New password</label>
                <div className="login-input-wrap">
                  <input
                    id="login-new-pass"
                    type={showNewPass ? "text" : "password"}
                    className="login-input login-input--pass"
                    placeholder="Min. 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    autoFocus
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="login-show-pass"
                    onClick={() => setShowNewPass((p) => !p)}
                    aria-label={showNewPass ? "Hide password" : "Show password"}
                    tabIndex={-1}
                  >
                    {showNewPass ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className="login-field">
                <label className="login-label" htmlFor="login-confirm-pass">Confirm password</label>
                <input
                  id="login-confirm-pass"
                  type={showNewPass ? "text" : "password"}
                  className="login-input"
                  placeholder="Repeat password"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  autoComplete="new-password"
                  disabled={loading}
                />
              </div>

              {error && (
                <div className="login-error" role="alert">
                  <span className="login-error-icon">⚠</span>
                  {error}
                </div>
              )}

              <button type="submit" className="login-submit" disabled={loading}>
                {loading ? <><span className="btn-spinner" /> Setting password…</> : "Set password &amp; sign in"}
              </button>
            </form>
          </>
        ) : (
          /* ── sign-in form ── */
          <>
            <h1 className="login-heading">Sign in to your account</h1>

            <form className="login-form" onSubmit={handleSignIn} noValidate>
              <div className="login-field">
                <label className="login-label" htmlFor="login-email">Email address</label>
                <input
                  id="login-email"
                  type="email"
                  className="login-input"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  autoFocus
                  disabled={loading}
                />
              </div>

              <div className="login-field">
                <label className="login-label" htmlFor="login-password">Password</label>
                <div className="login-input-wrap">
                  <input
                    id="login-password"
                    type={showPass ? "text" : "password"}
                    className="login-input login-input--pass"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="login-show-pass"
                    onClick={() => setShowPass((p) => !p)}
                    aria-label={showPass ? "Hide password" : "Show password"}
                    tabIndex={-1}
                  >
                    {showPass ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {error && (
                <div className="login-error" role="alert">
                  <span className="login-error-icon">⚠</span>
                  {error}
                </div>
              )}

              <button type="submit" className="login-submit" disabled={loading}>
                {loading ? <><span className="btn-spinner" /> Signing in…</> : "Sign in"}
              </button>
            </form>

            <p className="login-footer">
              Don&apos;t have an account?{" "}
              <span className="login-footer-hint">
                Contact your administrator to get access.
              </span>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
