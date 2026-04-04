import { Router } from "express";
import { AuthService } from "../services/auth.service";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

/** POST /auth/signup — create new account */
router.post("/signup", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) throw new Error("Email and password required");
    if (password.length < 8) throw new Error("Password must be 8+ characters");

    const { user, token } = await AuthService.signup(email, password);
    res.cookie("token", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" });
    res.status(201).json({ user });
  } catch (err) { next(err); }
});

/** POST /auth/signin — authenticate and receive token */
router.post("/signin", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { user, token } = await AuthService.signin(email, password);
    res.cookie("token", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" });
    res.json({ user });
  } catch (err) { next(err); }
});

/** POST /auth/signout — clear token cookie */
router.post("/signout", (_req, res) => {
  res.clearCookie("token");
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
