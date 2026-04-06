import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";

vi.mock("../lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create:     vi.fn(),
    },
  },
}));

vi.mock("bcryptjs", () => ({
  default: {
    hash:    vi.fn().mockResolvedValue("hashed-password"),
    compare: vi.fn(),
  },
}));

import { prisma }    from "../lib/prisma";
import bcrypt        from "bcryptjs";
import { createApp } from "../app";

const app       = createApp();
const mockUser  = prisma.user as any;
const mockHash  = bcrypt as any;

beforeEach(() => vi.clearAllMocks());

describe("POST /auth/signup", () => {
  it("creates a user and returns 201 with a cookie", async () => {
    mockUser.findUnique.mockResolvedValue(null);
    mockUser.create.mockResolvedValue({
      id: "u1", email: "alice@test.com", name: "Alice",
      plan: "FREE", createdAt: new Date(),
    });

    const res = await request(app)
      .post("/auth/signup")
      .send({ email: "alice@test.com", password: "password123", name: "Alice" });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("alice@test.com");
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("rejects duplicate email with 409", async () => {
    mockUser.findUnique.mockResolvedValue({ id: "u1", email: "alice@test.com" });

    const res = await request(app)
      .post("/auth/signup")
      .send({ email: "alice@test.com", password: "password123" });

    expect(res.status).toBe(409);
  });

  it("rejects missing fields with 400", async () => {
    const res = await request(app)
      .post("/auth/signup")
      .send({ email: "no-password@test.com" });

    expect(res.status).toBe(400);
  });
});

describe("POST /auth/signin", () => {
  it("returns a token cookie on valid credentials", async () => {
    mockUser.findUnique.mockResolvedValue({
      id: "u1", email: "bob@test.com", passwordHash: "hashed-password",
      plan: "FREE", name: "Bob", createdAt: new Date(),
    });
    mockHash.compare.mockResolvedValue(true);

    const res = await request(app)
      .post("/auth/signin")
      .send({ email: "bob@test.com", password: "correctpassword" });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("bob@test.com");
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("rejects wrong password with 401", async () => {
    mockUser.findUnique.mockResolvedValue({
      id: "u1", email: "bob@test.com", passwordHash: "hashed-password",
    });
    mockHash.compare.mockResolvedValue(false);

    const res = await request(app)
      .post("/auth/signin")
      .send({ email: "bob@test.com", password: "wrongpassword" });

    expect(res.status).toBe(401);
  });

  it("rejects unknown email with 401", async () => {
    mockUser.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post("/auth/signin")
      .send({ email: "nobody@test.com", password: "whatever" });

    expect(res.status).toBe(401);
  });
});

describe("GET /auth/me", () => {
  it("returns user info when authenticated", async () => {
    mockUser.findUnique.mockResolvedValue({
      id: "u1", email: "carol@test.com", name: "Carol",
      plan: "FREE", createdAt: new Date(),
    });

    const token = jwt.sign({ userId: "u1" }, process.env.JWT_SECRET!);
    const res   = await request(app)
      .get("/auth/me")
      .set("Cookie", `token=${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("carol@test.com");
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/auth/me");
    expect(res.status).toBe(401);
  });

  it("returns 401 with a tampered token", async () => {
    const res = await request(app)
      .get("/auth/me")
      .set("Cookie", "token=notavalidjwt");
    expect(res.status).toBe(401);
  });
});

describe("POST /auth/signout", () => {
  it("clears the token cookie", async () => {
    const res = await request(app).post("/auth/signout");
    expect(res.status).toBe(200);
    const cookie = res.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toMatch(/token=;/);
  });
});
