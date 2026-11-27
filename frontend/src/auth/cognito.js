/**
 * cognito.js
 *
 * Thin wrapper around Cognito's InitiateAuth / RefreshToken REST API.
 * No Amplify, no redirects, no extra dependencies.
 *
 * Uses USER_PASSWORD_AUTH which is enabled on this app client.
 * Tokens are stored in localStorage under a namespaced key.
 */

const REGION      = import.meta.env.VITE_COGNITO_REGION;
const CLIENT_ID   = import.meta.env.VITE_COGNITO_CLIENT_ID;
const ENDPOINT    = `https://cognito-idp.${REGION}.amazonaws.com/`;

const STORAGE_KEY = "rc_auth_tokens";
const SESSION_COOKIE = "rc_session";

function setSessionCookie(tokens) {
  const maxAge = Number(tokens?.expiresIn) || 3600;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SESSION_COOKIE}=1; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

function clearSessionCookie() {
  document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

// ─── token storage ────────────────────────────────────────────────────────────

export function saveTokens(tokens) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
  setSessionCookie(tokens);
}

export function loadTokens() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearTokens() {
  localStorage.removeItem(STORAGE_KEY);
  clearSessionCookie();
}

// ─── Cognito API helpers ──────────────────────────────────────────────────────

async function cognitoPost(action, body) {
  const res = await fetch(ENDPOINT, {
    method:  "POST",
    headers: {
      "Content-Type":  "application/x-amz-json-1.1",
      "X-Amz-Target": `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    // Cognito puts the human-readable message in __type + message
    throw new CognitoError(data.__type ?? "UnknownError", data.message ?? "Authentication failed.");
  }
  return data;
}

export class CognitoError extends Error {
  constructor(type, message) {
    super(message);
    this.type = type;
    this.name = "CognitoError";
  }
}

/** Map Cognito error __type to a user-friendly string. */
export function friendlyError(err) {
  if (!(err instanceof CognitoError)) return err.message;
  switch (err.type) {
    case "NotAuthorizedException":       return "Incorrect email or password.";
    case "UserNotFoundException":        return "No account found with that email.";
    case "UserNotConfirmedException":    return "Account not confirmed. Check your email for a verification link.";
    case "PasswordResetRequiredException": return "Password reset required. Check your email.";
    case "TooManyRequestsException":     return "Too many attempts. Please wait a moment and try again.";
    case "LimitExceededException":       return "Attempt limit exceeded. Please wait before retrying.";
    default:                             return err.message;
  }
}

// ─── auth operations ──────────────────────────────────────────────────────────

/**
 * Sign in with email + password.
 * Returns { AuthenticationResult, ChallengeName, Session } — callers must
 * check for ChallengeName === "NEW_PASSWORD_REQUIRED" and prompt accordingly.
 */
export async function signIn(email, password) {
  const data = await cognitoPost("InitiateAuth", {
    AuthFlow:       "USER_PASSWORD_AUTH",
    ClientId:       CLIENT_ID,
    AuthParameters: { USERNAME: email, PASSWORD: password },
  });

  // Challenge: user must set a new password before getting tokens
  if (data.ChallengeName === "NEW_PASSWORD_REQUIRED") {
    return { challengeName: "NEW_PASSWORD_REQUIRED", session: data.Session, email };
  }

  const tokens = data.AuthenticationResult;
  tokens.IssuedAt = Date.now();
  saveTokens(tokens);
  return { tokens };
}

/**
 * Complete the NEW_PASSWORD_REQUIRED challenge.
 * session  — the Session string Cognito returned in the challenge
 * email    — the username used to sign in
 * newPassword — the permanent password chosen by the user
 * Returns the saved tokens on success.
 */
export async function completeNewPassword(session, email, newPassword) {
  const data = await cognitoPost("RespondToAuthChallenge", {
    ChallengeName:      "NEW_PASSWORD_REQUIRED",
    ClientId:           CLIENT_ID,
    Session:            session,
    ChallengeResponses: { USERNAME: email, NEW_PASSWORD: newPassword },
  });

  const tokens = data.AuthenticationResult;
  tokens.IssuedAt = Date.now();
  saveTokens(tokens);
  return tokens;
}

/**
 * Refresh the access token using the stored refresh token.
 * Returns updated tokens or null if the refresh token has expired.
 */
export async function refreshSession() {
  const stored = loadTokens();
  if (!stored?.RefreshToken) return null;

  try {
    const data = await cognitoPost("InitiateAuth", {
      AuthFlow:       "REFRESH_TOKEN_AUTH",
      ClientId:       CLIENT_ID,
      AuthParameters: { REFRESH_TOKEN: stored.RefreshToken },
    });
    const tokens = {
      ...stored,
      ...data.AuthenticationResult,
      IssuedAt: Date.now(),
    };
    saveTokens(tokens);
    return tokens;
  } catch {
    clearTokens();
    return null;
  }
}

/**
 * Revoke the refresh token then clear local storage.
 * Falls back to just clearing storage if revocation fails.
 */
export async function signOut() {
  const stored = loadTokens();
  if (stored?.AccessToken) {
    try {
      await cognitoPost("GlobalSignOut", { AccessToken: stored.AccessToken });
    } catch {
      // ignore — clear locally regardless
    }
  }
  clearTokens();
}

/**
 * Decode the IdToken payload (JWT, no signature verification needed client-side).
 * Returns { email, name, sub, ... } or null.
 */
export function decodeIdToken(idToken) {
  if (!idToken) return null;
  try {
    const payload = idToken.split(".")[1];
    // base64url → base64 → JSON
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Returns true when the access token is within 5 minutes of expiry.
 */
export function isTokenExpiringSoon(tokens) {
  if (!tokens?.IssuedAt || !tokens?.ExpiresIn) return true;
  const expiresAt = tokens.IssuedAt + tokens.ExpiresIn * 1000;
  return Date.now() > expiresAt - 5 * 60 * 1000;
}
