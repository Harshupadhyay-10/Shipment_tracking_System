import { mkdirSync, writeFileSync } from "node:fs";
import { bootstrapRoles, Session } from "../support/api";
import { AUTH_DIR, CLIENT_URL } from "../support/env";
import { rolesFile, storageStateFile, test } from "../support/fixtures";

// The client keeps its session in localStorage under "gobetween_user".
// Writing that straight into a storage state skips a UI login per test,
// which keeps the suite fast and well under the login rate limit.
const storageStateFor = ({ password: _password, ...session }: Session & { password?: string }) => ({
  cookies: [],
  origins: [{ origin: CLIENT_URL, localStorage: [{ name: "gobetween_user", value: JSON.stringify(session) }] }],
});

test("bootstrap signed-in sessions for browser tests", async ({ apiBaseURL }) => {
  const roles = await bootstrapRoles(apiBaseURL);
  mkdirSync(AUTH_DIR, { recursive: true });
  writeFileSync(rolesFile("ui"), JSON.stringify(roles, null, 2));
  writeFileSync(storageStateFile("ui", "admin"), JSON.stringify(storageStateFor(roles.admin)));
  writeFileSync(storageStateFile("ui", "employee"), JSON.stringify(storageStateFor(roles.employee)));
});
