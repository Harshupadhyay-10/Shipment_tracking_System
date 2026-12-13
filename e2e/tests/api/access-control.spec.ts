import { expectStatus } from "../../support/api";
import { expect, test } from "../../support/fixtures";

type Role = "anonymous" | "customer" | "employee" | "admin";

// Expected status per role for every protected endpoint. This table is the
// access-control spec: changing a route's guard without updating it fails CI.
const matrix: { method: "get" | "post" | "delete"; path: string; expected: Record<Role, number> }[] = [
  { method: "get", path: "shipments", expected: { anonymous: 401, customer: 403, employee: 200, admin: 200 } },
  { method: "post", path: "shipments", expected: { anonymous: 401, customer: 403, employee: 400, admin: 400 } },
  { method: "get", path: "employees", expected: { anonymous: 401, customer: 403, employee: 403, admin: 200 } },
  { method: "post", path: "employees", expected: { anonymous: 401, customer: 403, employee: 403, admin: 400 } },
  { method: "delete", path: "employees/000000000000000000000000", expected: { anonymous: 401, customer: 403, employee: 403, admin: 404 } },
  { method: "get", path: "users", expected: { anonymous: 401, customer: 403, employee: 403, admin: 200 } },
];

for (const { method, path, expected } of matrix) {
  test.describe(`${method.toUpperCase()} /${path}`, () => {
    for (const role of Object.keys(expected) as Role[]) {
      test(`${role} gets ${expected[role]}`, async ({ anonApi, customer, roles }) => {
        const token = { anonymous: undefined, customer: customer.token, employee: roles.employee.token, admin: roles.admin.token }[role];
        // POST with an empty body: we only care whether the guard lets the request through.
        const res = await anonApi.request[method](path, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          data: method === "post" ? {} : undefined,
        });
        await expectStatus(res, expected[role]);
      });
    }
  });
}

test.describe("token validation", () => {
  test("rejects a malformed token", async ({ anonApi }) => {
    const res = await anonApi.withToken("not.a.jwt").listShipments();
    await expectStatus(res, 401);
  });

  test("rejects a token whose payload was tampered with", async ({ anonApi, customer }) => {
    // Swap the payload for one claiming role=admin but keep the original signature.
    const [header, payload, signature] = customer.token.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...claims, role: "admin" })).toString("base64url");

    const res = await anonApi.withToken(`${header}.${forged}.${signature}`).listCustomers();
    await expectStatus(res, 401);
  });

  test("rejects a scheme other than Bearer", async ({ anonApi, roles }) => {
    const res = await anonApi.request.get("shipments", { headers: { Authorization: `Basic ${roles.admin.token}` } });
    await expectStatus(res, 401);
  });
});

test("customer and employee listings never expose password hashes", async ({ adminApi, customer }) => {
  expect(customer.id).toBeTruthy(); // ensures at least one customer exists
  for (const res of [await adminApi.listCustomers(), await adminApi.listEmployees()]) {
    await expectStatus(res, 200);
    const rows: Record<string, unknown>[] = await res.json();
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row).not.toHaveProperty("password");
  }
});
