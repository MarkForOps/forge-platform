import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const JWT_EXPIRES_IN = "7d";

/**
 * AuthService — handles user signup, signin, and profile retrieval.
 * All passwords are hashed with bcrypt (12 rounds).
 * Tokens are signed JWTs containing { userId }.
 */
export class AuthService {
  /** Create a new user account and return a signed token. */
  static async signup(email: string, password: string) {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw Object.assign(new Error("Email already in use"), { status: 409 });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { email, passwordHash },
      select: { id: true, email: true, plan: true, creditsRemaining: true, createdAt: true },
    });

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
    return { user, token };
  }

  /** Verify credentials and return a signed token. */
  static async signin(email: string, password: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw Object.assign(new Error("Invalid credentials"), { status: 401 });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw Object.assign(new Error("Invalid credentials"), { status: 401 });

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
    const { passwordHash: _, ...safeUser } = user;
    return { user: safeUser, token };
  }

  /** Fetch a user's public profile by ID. */
  static async getUser(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, plan: true, creditsRemaining: true, createdAt: true },
    });
    if (!user) throw Object.assign(new Error("User not found"), { status: 404 });
    return user;
  }
}
