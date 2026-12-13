import { mkdirSync, writeFileSync } from "node:fs";
import { bootstrapRoles } from "../support/api";
import { AUTH_DIR } from "../support/env";
import { rolesFile, test } from "../support/fixtures";

test("bootstrap admin and employee for API tests", async ({ apiBaseURL }) => {
  const roles = await bootstrapRoles(apiBaseURL);
  mkdirSync(AUTH_DIR, { recursive: true });
  writeFileSync(rolesFile("api"), JSON.stringify(roles, null, 2));
});
