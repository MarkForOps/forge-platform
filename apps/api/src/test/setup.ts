// Global test setup — runs before every test file
import { vi } from "vitest";

// Silence console output during tests
vi.spyOn(console, "log").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});
vi.spyOn(console, "error").mockImplementation(() => {});

// Stub environment variables used by the app
process.env.JWT_SECRET    = "test-secret";
process.env.NODE_ENV      = "test";
process.env.FRONTEND_URL  = "http://localhost:5173";
