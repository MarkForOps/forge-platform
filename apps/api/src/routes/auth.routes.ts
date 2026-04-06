import { Router } from "express";
import { AuthService } from "../services/auth.service";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

/**
 * Cookie options.
 * In production the API (Railway) and frontend (Vercel) are on different
 * domains, so we need SameSite=None + Secure to allow cross-site cookies.
 * In dev we stay with Lax (no HTTPS required on localhost).
 */
function cookieOpts(): import("express").CookieOptions {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure:   isProd,
    sameSite: isProd ? "none" : "lax",
    maxAge:   7 * 24 * 60 * 60 * 1000, // 7 days
    path:     "/",
  };
}

/** POST /auth/signup — create new account */
router.post("/signup", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)   return res.status(400).json({ error: "email and password are required" });
    if (password.length < 8)   return res.status(400).json({ error: "Password must be at least 8 characters" });

    const { user, token } = await AuthService.signup(email, password);
    res.cookie("token", token, cookieOpts());
    res.status(201).json({ user });
  } catch (err) { next(err); }
});

/** POST /auth/signin — authenticate and receive token */
router.post("/signin", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { user, token } = await AuthService.signin(email, password);
    res.cookie("token", token, cookieOpts());
    res.json({ user });
  } catch (err) { next(err); }
});

/** POST /auth/signout — clear token cookie */
router.post("/signout", (_req, res) => {
  res.clearCookie("token", cookieOpts());
  res.json({ success: true });
});

/** GET /auth/me — return current user profile */
router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await AuthService.getUser(req.userId!);
    res.json({ user });
  } catch (err) { next(err); }
});

export { router as authRouter };
