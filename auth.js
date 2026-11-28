import { createRemoteJWKSet, jwtVerify } from "jose";

const liveClientUrl = "https://moholla-client.vercel.app";
const configuredClientUrl = (
  process.env.CLIENT_URL ||
  (process.env.NODE_ENV === "production" || process.env.VERCEL
    ? liveClientUrl
    : "http://localhost:3000")
).replace(/\/$/, "");

// Better Auth publishes its public signing keys here (jwt plugin).
const primaryJwks = createRemoteJWKSet(new URL(`${configuredClientUrl}/api/auth/jwks`));
const fallbackJwks =
  configuredClientUrl !== liveClientUrl
    ? createRemoteJWKSet(new URL(`${liveClientUrl}/api/auth/jwks`))
    : null;

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: "Sign in to continue." });
  }

  let payload;
  let verifyErr;

  try {
    const verified = await jwtVerify(token, primaryJwks);
    payload = verified.payload;
  } catch (err) {
    verifyErr = err;
    if (fallbackJwks) {
      try {
        const verified = await jwtVerify(token, fallbackJwks);
        payload = verified.payload;
        verifyErr = null;
      } catch (fErr) {
        verifyErr = fErr;
      }
    }
  }

  if (verifyErr || !payload?.email) {
    console.error("[Auth Error] Token verification failed:", verifyErr?.message || "No email in payload");
    return res.status(401).json({
      message: "Your session has expired. Please sign in again.",
      detail: verifyErr?.message,
    });
  }

  req.user = {
    email: payload.email,
    name: payload.name || "Volunteer",
    image: payload.image || "",
  };
  next();
}
