import { test as base } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GoBetweenApi, Session } from "./api";
import { AUTH_DIR } from "./env";

export type Roles = { admin: Session & { password: string }; employee: Session & { password: string } };

export const rolesFile = (suite: string) => path.join(AUTH_DIR, `${suite}-roles.json`);
export const storageStateFile = (suite: string, role: string) => path.join(AUTH_DIR, `${suite}-${role}.json`);

export type Options = {
  /** Base URL of the API instance this project talks to. */
  apiBaseURL: string;
  /** Which setup project's sessions to load ("api" or "ui"). */
  suite: string;
};

type Fixtures = {
  roles: Roles;
  anonApi: GoBetweenApi;
  adminApi: GoBetweenApi;
  employeeApi: GoBetweenApi;
  /** A freshly registered customer, with its own token. */
  customer: Session & { password: string };
  customerApi: GoBetweenApi;
};

export const test = base.extend<Options & Fixtures>({
  apiBaseURL: ["", { option: true }],
  suite: ["api", { option: true }],

  roles: async ({ suite }, use) => {
    await use(JSON.parse(readFileSync(rolesFile(suite), "utf8")));
  },

  anonApi: async ({ apiBaseURL }, use) => {
    const api = await GoBetweenApi.create(apiBaseURL);
    await use(api);
    await api.request.dispose();
  },

  adminApi: async ({ anonApi, roles }, use) => use(anonApi.withToken(roles.admin.token)),
  employeeApi: async ({ anonApi, roles }, use) => use(anonApi.withToken(roles.employee.token)),

  customer: async ({ anonApi }, use) => {
    const { makeUser } = await import("./data");
    const body = makeUser();
    const res = await anonApi.register(body);
    await use({ ...(await res.json()), password: body.password });
  },
  customerApi: async ({ anonApi, customer }, use) => use(anonApi.withToken(customer.token)),
});

export { expect } from "@playwright/test";
