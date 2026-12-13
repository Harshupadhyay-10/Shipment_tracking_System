import { expectStatus } from "../../support/api";
import { makeUser } from "../../support/data";
import { expect, test } from "../../support/fixtures";

const JWT = /^[\w-]+\.[\w-]+\.[\w-]+$/;

test.describe("POST /auth/register", () => {
  test("creates a customer and returns a token without the password hash", async ({ anonApi }) => {
    const user = makeUser();
    const res = await anonApi.register(user);
    await expectStatus(res, 201);

    const body = await res.json();
    expect(body).toMatchObject({ name: user.name, email: user.email, role: "customer" });
    expect(body.token).toMatch(JWT);
    expect(body).not.toHaveProperty("password");
  });

  test("ignores a client-supplied role and always creates a customer", async ({ anonApi }) => {
    // Privilege escalation check: the public signup must never mint an admin.
    const res = await anonApi.register({ ...makeUser(), role: "admin" });
    await expectStatus(res, 201);
    expect((await res.json()).role).toBe("customer");
  });

  for (const field of ["name", "email", "password", "phone", "address"]) {
    test(`rejects a missing ${field}`, async ({ anonApi }) => {
      const res = await anonApi.register(makeUser({ [field]: undefined }));
      await expectStatus(res, 400);
      expect((await res.json()).message).toMatch(/required/i);
    });
  }

  test("rejects a password shorter than 8 characters", async ({ anonApi }) => {
    const res = await anonApi.register(makeUser({ password: "1234567" }));
    await expectStatus(res, 400);
    expect((await res.json()).message).toBe("Password must be at least 8 characters");
  });

  test("accepts a password of exactly 8 characters (boundary)", async ({ anonApi }) => {
    await expectStatus(await anonApi.register(makeUser({ password: "12345678" })), 201);
  });

  test("rejects a duplicate email, case-insensitively", async ({ anonApi }) => {
    const user = makeUser();
    await expectStatus(await anonApi.register(user), 201);

    const res = await anonApi.register(makeUser({ email: user.email.toUpperCase() }));
    await expectStatus(res, 400);
    expect((await res.json()).message).toMatch(/already exists/);
  });
});

test.describe("POST /auth/login", () => {
  test("logs in a registered customer", async ({ anonApi, customer }) => {
    const res = await anonApi.login(customer.email, customer.password);
    await expectStatus(res, 200);
    const body = await res.json();
    expect(body).toMatchObject({ email: customer.email, role: "customer" });
    expect(body.token).toMatch(JWT);
  });

  test("treats the email as case-insensitive", async ({ anonApi, customer }) => {
    await expectStatus(await anonApi.login(customer.email.toUpperCase(), customer.password), 200);
  });

  test("returns the same generic error for a wrong password and an unknown email", async ({ anonApi, customer }) => {
    // Different messages would let an attacker enumerate registered emails.
    const wrongPassword = await anonApi.login(customer.email, "not-the-password");
    const unknownEmail = await anonApi.login("nobody@example.test", "whatever123");

    await expectStatus(wrongPassword, 401);
    await expectStatus(unknownEmail, 401);
    expect(await wrongPassword.json()).toEqual(await unknownEmail.json());
  });

  test("rejects a request with no credentials", async ({ anonApi }) => {
    const res = await anonApi.request.post("auth/login", { data: {} });
    await expectStatus(res, 400);
  });
});
