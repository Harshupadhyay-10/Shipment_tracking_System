import { makeUser } from "../../support/data";
import { expect, test } from "../../support/ui";

test.describe("Sign up", () => {
  test("a new customer signs up and is logged in straight away @mobile", async ({ page, signupPage, nav }) => {
    const user = makeUser({ name: "Priya Nair" });
    await signupPage.goto();
    await signupPage.signUp(user);

    await expect(page).toHaveURL("/");
    await expect(nav.userInfo).toContainText("Priya Nair (customer)");
    await expect(nav.link("Login")).toHaveCount(0);
    await expect(nav.link("Admin Dashboard")).toHaveCount(0);
  });

  test("signing up with an email that already exists shows the server error", async ({ customer, signupPage, page }) => {
    await signupPage.goto();
    await signupPage.signUp(makeUser({ email: customer.email }));
    await expect(signupPage.error).toHaveText("An account with this email already exists");
    await expect(page).toHaveURL("/signup");
  });

  test("the browser blocks submission while required fields are empty", async ({ page, signupPage }) => {
    let registerCalls = 0;
    page.on("request", (r) => r.url().endsWith("/auth/register") && registerCalls++);

    await signupPage.goto();
    await signupPage.submit.click();

    const nameValid = await page.getByPlaceholder("Full Name").evaluate((el: HTMLInputElement) => el.validity.valid);
    expect(nameValid).toBe(false);
    expect(registerCalls).toBe(0);
  });
});

test.describe("Login and logout", () => {
  test("wrong credentials show an error and keep the user logged out", async ({ customer, loginPage, nav }) => {
    await loginPage.goto();
    await loginPage.login(customer.email, "definitely-wrong");
    await expect(loginPage.error).toHaveText("Invalid email or password");
    await expect(nav.link("Login")).toBeVisible();
  });

  test("an admin logs in through the form and lands on the dashboard", async ({ page, roles, loginPage, nav }) => {
    await loginPage.goto();
    await loginPage.login(roles.admin.email, roles.admin.password);
    await expect(page).toHaveURL("/admin");
    await expect(nav.link("Admin Dashboard")).toBeVisible();
  });

  test("logging out clears the stored session", async ({ page, customer, nav }) => {
    // Seed a customer session the same way the app stores it.
    await page.addInitScript((session) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem("gobetween_user", JSON.stringify(session));
        sessionStorage.setItem("seeded", "1");
      }
    }, customer);
    await page.goto("/");
    await expect(nav.userInfo).toContainText(customer.name);

    await nav.logoutButton.click();

    await expect(nav.link("Login")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("gobetween_user"))).toBeNull();
    await page.reload();
    await expect(nav.link("Login")).toBeVisible();
  });

  test("an employee is taken to the employee dashboard after login @known-bug", async ({ page, roles, loginPage }) => {
    test.fail(true, "BUG-08: Login.jsx only special-cases admin; employees land on the public tracking page");
    await loginPage.goto();
    await loginPage.login(roles.employee.email, roles.employee.password);
    await expect(page).toHaveURL("/employee");
  });
});

test.describe("Route guards", () => {
  for (const path of ["/admin", "/employee"]) {
    test(`an anonymous visitor to ${path} is sent to login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL("/login");
    });
  }

  test("a customer cannot open the admin dashboard", async ({ page, customer }) => {
    await page.addInitScript((s) => localStorage.setItem("gobetween_user", JSON.stringify(s)), customer);
    await page.goto("/admin");
    await expect(page).toHaveURL("/");
  });

  test("a forged admin session in localStorage still gets no data from the API", async ({ page, customer }) => {
    // The client trusts localStorage for routing, so the real guard must be the API.
    await page.addInitScript((s) => localStorage.setItem("gobetween_user", JSON.stringify({ ...s, role: "admin" })), customer);
    const shipments = page.waitForResponse((r) => r.url().endsWith("/api/shipments") && r.request().method() === "GET");
    await page.goto("/admin");

    expect((await shipments).status()).toBe(403);
    await expect(page.getByText("No shipments yet.")).toBeVisible();
  });
});
