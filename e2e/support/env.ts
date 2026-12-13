// One isolated API instance per suite. The login rate limiter allows 10 attempts
// per 15 minutes per IP, so sharing one server would make suites trip each other.
export const PORTS = {
  api: 5101, // API contract tests
  ui: 5102, // backend for the browser tests
  security: 5103, // lockout and rate-limit tests that deliberately exhaust limits
  auth: 5104, // signup/login tests, which spend login attempts
  client: 5174, // Vite dev server for the browser tests
} as const;

export const apiUrl = (port: number) => `http://localhost:${port}/api/`;
export const CLIENT_URL = `http://localhost:${PORTS.client}`;

export const SETUP_SECRET = "e2e-setup-secret";
export const AUTH_DIR = ".auth";
