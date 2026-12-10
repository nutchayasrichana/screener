import { Hono } from "hono";

// The Hono app holds all HTTP routes.
// It is kept separate from index.ts so tests can use it without starting a real server.
export const app = new Hono();

// Simple check that the server is running.
app.get("/health", (c) => c.json({ ok: true }));
