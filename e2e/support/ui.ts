import { AdminDashboardPage, LoginPage, NavBar, SignupPage, TrackPage } from "../pages";
import { storageStateFile, test as apiTest } from "./fixtures";

/** Canned India Post response, so tests never depend on the real pincode API. */
export const PINCODES: Record<string, { State: string; District: string }> = {
  "400069": { State: "Maharashtra", District: "Mumbai" },
  "411001": { State: "Maharashtra", District: "Pune" },
};

type UiFixtures = {
  mockPincodeApi: void;
  nav: NavBar;
  loginPage: LoginPage;
  signupPage: SignupPage;
  trackPage: TrackPage;
  adminPage: AdminDashboardPage;
};

export const test = apiTest.extend<UiFixtures>({
  // Auto fixture: every browser test gets the third-party pincode API stubbed.
  mockPincodeApi: [
    async ({ context }, use) => {
      await context.route("https://api.postalpincode.in/pincode/*", (route) => {
        const pin = route.request().url().split("/").pop()!;
        const hit = PINCODES[pin];
        return route.fulfill({
          json: hit
            ? [{ Status: "Success", PostOffice: [{ State: hit.State, District: hit.District }] }]
            : [{ Status: "Error", PostOffice: null }],
        });
      });
      await use();
    },
    { auto: true },
  ],
  nav: async ({ page }, use) => use(new NavBar(page)),
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  signupPage: async ({ page }, use) => use(new SignupPage(page)),
  trackPage: async ({ page }, use) => use(new TrackPage(page)),
  adminPage: async ({ page }, use) => use(new AdminDashboardPage(page)),
});

export const asAdmin = { storageState: storageStateFile("ui", "admin") };
export const asEmployee = { storageState: storageStateFile("ui", "employee") };

export { expect } from "@playwright/test";
