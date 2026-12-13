import { asEmployee, expect, test } from "../../support/ui";

test.use(asEmployee);

test.describe("Employee dashboard", () => {
  test("shows shipments created by anyone", async ({ page, adminApi }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    await page.goto("/employee");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Employee Dashboard/);
    await expect(page.getByRole("row").filter({ hasText: trackingNumber })).toBeVisible();
  });

  test("never shows buying or selling rates or margins", async ({ page, adminApi }) => {
    await adminApi.seedShipment();
    await page.goto("/employee");
    const header = page.getByRole("table").getByRole("row").first();
    await expect(header).toBeVisible();
    for (const column of ["Buying Rate", "Selling Rate", "Margin"]) {
      await expect(header.getByRole("columnheader", { name: column })).toHaveCount(0);
    }
  });

  test("offers only statuses the API accepts", async ({ page, adminApi }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    await page.goto("/employee");
    const options = page.getByRole("row").filter({ hasText: trackingNumber }).getByRole("combobox").locator("option:not([disabled])");
    await expect(options).toHaveText(["Booked", "Picked Up", "In Transit", "Out for Delivery", "Delivered", "Cancelled"]);
  });

  test("is redirected away from the admin dashboard", async ({ page, nav }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL("/");
    await expect(nav.link("Employee Dashboard")).toBeVisible();
    await expect(nav.link("Admin Dashboard")).toHaveCount(0);
  });
});
