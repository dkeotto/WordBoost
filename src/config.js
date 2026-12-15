/**
 * Ortam yapılandırması + production fail-fast kontrolleri.
 * server.js yalnızca buradan okur; secrets ve URL çözümlemesi tek yerde.
 */

// ── Güvenlik: production'da eksik / varsayılan sırlarla başlatmayı reddet (fail-fast) ──
const IS_PRODUCTION =
  String(process.env.NODE_ENV || "").toLowerCase() === "production" ||
  Boolean(process.env.RAILWAY_PUBLIC_DOMAIN) ||
  Boolean(process.env.RENDER_EXTERNAL_URL);

if (IS_PRODUCTION) {
  const required = {
    SESSION_SECRET: ["gizli_anahtar_session"],
    JWT_SECRET: ["SECRET_KEY"],
  };
  for (const [name, weak] of Object.entries(required)) {
    const val = String(process.env[name] || "").trim();
    if (val.length < 12 || weak.includes(val)) {
      console.error(
        `[FATAL] ${name} production'da zorunludur ve varsayılan/gevşek değer olamaz (en az 12 karakter).`
      );
      process.exit(1);
    }
  }

  // ADMIN_SECRET opsiyoneldir: yoksa admin JWT imzası JWT_SECRET'e düşer (bkz. getAdminJwtSecret).
  const adminSecret = String(process.env.ADMIN_SECRET || "").trim();
  if (adminSecret.length < 12) {
    console.warn(
      "[WARN] ADMIN_SECRET tanımlı/gevşek; admin panel JWT imzası JWT_SECRET üzerinden yapılacak."
    );
  }
}

const JWT_SECRET = String(process.env.JWT_SECRET || "SECRET_KEY");
const SESSION_SECRET = process.env.SESSION_SECRET || "dev_only_session_secret";

/** Admin panel: JWT imza anahtarı (ADMIN_SECRET ≥12 ise o, yoksa JWT_SECRET). Çoklu Railway pod'da bellek oturumu kullanılmaz. */
function getAdminJwtSecret() {
  const a = process.env.ADMIN_SECRET;
  if (a && String(a).trim().length >= 12) return String(a).trim();
  return JWT_SECRET;
}

// DYNAMIC FRONTEND URL CONFIGURATION
let FRONTEND_URL = process.env.FRONTEND_URL ? process.env.FRONTEND_URL.replace(/\/$/, "") : "";
let BACKEND_URL = process.env.BACKEND_URL ? process.env.BACKEND_URL.replace(/\/$/, "") : "";

// Auto-detect Railway
if (process.env.RAILWAY_PUBLIC_DOMAIN) {
  const railwayUrl = `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  if (!BACKEND_URL) BACKEND_URL = railwayUrl;
  if (!FRONTEND_URL) FRONTEND_URL = railwayUrl;
  console.log("?? Railway Environment Detected");
}

// Auto-detect Render
if (process.env.RENDER_EXTERNAL_URL) {
  const renderUrl = process.env.RENDER_EXTERNAL_URL.replace(/\/$/, "");
  if (!BACKEND_URL) BACKEND_URL = renderUrl;
  if (!FRONTEND_URL) FRONTEND_URL = renderUrl;
  console.log("?? Render Environment Detected");
}

// Defaults
if (!BACKEND_URL) BACKEND_URL = "http://localhost:3000";
if (!FRONTEND_URL) FRONTEND_URL = "http://localhost:5173";

/** Google OAuth redirect_uri: prod'da ana domain (Vercel) /api/auth/... → proxy ile Railway */
function isLocalFrontendUrl(url) {
  if (!url) return true;
  try {
    const u = String(url).toLowerCase();
    return u.includes("localhost") || u.startsWith("http://127.");
  } catch {
    return true;
  }
}

function resolveGoogleOAuthCallbackUrl() {
  if (process.env.GOOGLE_CALLBACK_URL) {
    return String(process.env.GOOGLE_CALLBACK_URL).replace(/\/$/, "");
  }
  const fe =
    FRONTEND_URL && !isLocalFrontendUrl(FRONTEND_URL)
      ? String(FRONTEND_URL).replace(/\/$/, "")
      : "";
  if (fe) return `${fe}/api/auth/google/callback`;
  return `${String(BACKEND_URL).replace(/\/$/, "")}/auth/google/callback`;
}

const GOOGLE_OAUTH_CALLBACK_URL = resolveGoogleOAuthCallbackUrl();

console.log("?? Final Configuration:");
console.log(`   - FRONTEND: ${FRONTEND_URL}`);
console.log(`   - BACKEND: ${BACKEND_URL}`);
console.log("?? Google OAuth redirect (callback) URL:", GOOGLE_OAUTH_CALLBACK_URL);

const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || "").trim();
const GOOGLE_CLIENT_SECRET = String(process.env.GOOGLE_CLIENT_SECRET || "").trim();
const GOOGLE_OAUTH_CONFIGURED =
  GOOGLE_CLIENT_ID &&
  GOOGLE_CLIENT_SECRET &&
  !GOOGLE_CLIENT_ID.includes("BURAYA") &&
  !GOOGLE_CLIENT_SECRET.includes("BURAYA");

if (IS_PRODUCTION && !GOOGLE_OAUTH_CONFIGURED) {
  console.warn(
    "[WARN] GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET tanımlı değil; Google ile giriş çalışmayacak."
  );
}

module.exports = {
  IS_PRODUCTION,
  JWT_SECRET,
  SESSION_SECRET,
  getAdminJwtSecret,
  FRONTEND_URL,
  BACKEND_URL,
  isLocalFrontendUrl,
  resolveGoogleOAuthCallbackUrl,
  GOOGLE_OAUTH_CALLBACK_URL,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_OAUTH_CONFIGURED,
};
