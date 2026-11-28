import { createRemoteJWKSet, jwtVerify, importJWK } from "jose";
import { getDb } from "./db.js";

const liveClientUrl = "https://moholla-client.vercel.app";
const configuredClientUrl = (
  process.env.CLIENT_URL ||
  (process.env.NODE_ENV === "production" || process.env.VERCEL
    ? liveClientUrl
    : "http://localhost:3000")
).replace(/\/$/, "");

// Remote JWKS sets
const primaryJwks = createRemoteJWKSet(new URL(`${configuredClientUrl}/api/auth/jwks`));
const fallbackJwks =
  configuredClientUrl !== liveClientUrl
    ? createRemoteJWKSet(new URL(`${liveClientUrl}/api/auth/jwks`))
    : null;

// Cache imported DB keys in memory to avoid repeated DB queries
let cachedDbKeys = null;
let lastDbKeyFetch = 0;

async function getDbKeys() {
  const now = Date.now();
  if (cachedDbKeys && now - lastDbKeyFetch < 60000) {
    return cachedDbKeys;
  }
  try {
    const db = await getDb();
    const keyDocs = await db.collection("jwks").find().toArray();
    const imported = [];
    for (const doc of keyDocs) {
      if (doc.publicKey) {
        try {
          const parsed = typeof doc.publicKey === "string" ? JSON.parse(doc.publicKey) : doc.publicKey;
          const key = await importJWK(parsed, doc.alg || "EdDSA");
          imported.push(key);
        } catch (e) {
          console.warn("[JWKS DB Parse Error]:", e.message);
        }
      }
    }
    cachedDbKeys = imported;
    lastDbKeyFetch = now;
    return imported;
  } catch (err) {
    console.warn("[JWKS DB Fetch Error]:", err.message);
    return cachedDbKeys || [];
  }
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: "Sign in to continue." });
  }

  let payload;
  let verifyErr;

  // Tier 1: Primary Remote JWKS
  try {
    const verified = await jwtVerify(token, primaryJwks);
    payload = verified.payload;
  } catch (err) {
    verifyErr = err;

    // Tier 2: Fallback Remote JWKS (live client URL)
    if (fallbackJwks) {
      try {
        const verified = await jwtVerify(token, fallbackJwks);
        payload = verified.payload;
        verifyErr = null;
      } catch (fErr) {
        verifyErr = fErr;
      }
    }

    // Tier 3: Direct MongoDB JWKS keys (failsafe if Vercel serverless has outbound HTTP restrictions)
    if (!payload) {
      try {
        const dbKeys = await getDbKeys();
        for (const key of dbKeys) {
          try {
            const verified = await jwtVerify(token, key);
            payload = verified.payload;
            verifyErr = null;
            break;
          } catch {
            // continue checking other keys if any
          }
        }
      } catch (dbErr) {
        console.warn("[Tier 3 Auth Error]:", dbErr.message);
      }
    }
  }

  if (verifyErr && !payload) {
    console.error("[Auth Error] Token verification failed:", verifyErr?.message);
    return res.status(401).json({
      message: "Your session has expired. Please sign in again.",
      detail: verifyErr?.message,
    });
  }

  if (!payload || !payload.email) {
    return res.status(401).json({ message: "Invalid session token. Please sign in again." });
  }

  req.user = {
    email: payload.email,
    name: payload.name || "Volunteer",
    image: payload.image || "",
  };
  next();
}
