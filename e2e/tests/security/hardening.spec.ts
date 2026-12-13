import { expectStatus } from "../../support/api";
import { makeUser, STRONG_PASSWORD, uniqueEmail } from "../../support/data";
import { SETUP_SECRET } from "../../support/env";
import { expect, test } from "../../support/fixtures";

// These tests run in order against their own API instance: they count login
// attempts and deliberately exhaust the rate limiter, which would break any
// other suite sharing the server.
test.describe.configure({ mode: "serial" });

const admin = () => ({ name: "Owner", email: uniqueEmail("owner"), password: STRONG_PASSWORD, phone: "9000000009", address: "HQ" });

test("locks an account after 5 failed logins and refuses even the right password", async ({ anonApi }) => {
  const user = makeUser();
  await expectStatus(await anonApi.register(user), 201);

  for (let attempt = 1; attempt <= 5; attempt++) {
    await expectStatus(await anonApi.login(user.email, "wrong-password"), 401);
  }

  const locked = await anonApi.login(user.email, user.password);
  await expectStatus(locked, 423);
  expect((await locked.json()).message).toMatch(/Account locked\. Try again in 15 minute/);
});

test.describe("one-time admin setup", () => {
  test("rejects a wrong setup secret", async ({ anonApi }) => {
    const res = await anonApi.setupAdmin({ ...admin(), setupSecret: "guess" });
    await expectStatus(res, 403);
  });

  test("validates a missing password with 400, not 500 @known-bug", async ({ anonApi }) => {
    test.fail(true, "BUG-03: setupAdmin reads password.length before checking the field exists, so it crashes with 500");
    const { password: _omit, ...noPassword } = admin();
    await expectStatus(await anonApi.setupAdmin({ ...noPassword, setupSecret: SETUP_SECRET }), 400);
  });

  test("creates the first admin, then locks itself permanently", async ({ anonApi }) => {
    await expectStatus(await anonApi.setupAdmin({ ...admin(), setupSecret: SETUP_SECRET }), 201);

    const second = await anonApi.setupAdmin({ ...admin(), setupSecret: SETUP_SECRET });
    await expectStatus(second, 403);
    expect((await second.json()).message).toMatch(/setup is locked/);
  });
});

test("rate-limits auth endpoints to 10 requests per 15 minutes per IP", async ({ anonApi }) => {
  // Earlier tests in this file already used some of the budget; keep going until blocked.
  let res;
  for (let i = 0; i < 12; i++) {
    res = await anonApi.login("flood@example.test", "whatever123");
    if (res.status() === 429) break;
  }
  await expectStatus(res!, 429);
  expect((await res!.json()).message).toMatch(/Too many attempts/);
  expect(res!.headers()["ratelimit-limit"] ?? res!.headers()["ratelimit-policy"]).toBeTruthy();
});
