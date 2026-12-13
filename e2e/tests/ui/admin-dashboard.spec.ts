import { STRONG_PASSWORD, TRACKING_NUMBER, uniqueEmail } from "../../support/data";
import { asAdmin, expect, test } from "../../support/ui";

test.use(asAdmin);

const sender = { name: "Ravi Sharma", phone: "9812345678", address: "Plot 4, Andheri East", pincode: "400069", state: "Maharashtra", city: "Mumbai" };
const receiver = { name: "Anita Rao", phone: "9900112233", address: "22 Residency Road", pincode: "411001", state: "Maharashtra", city: "Pune" };

test.describe("Admin dashboard", () => {
  test("creates a shipment end to end, and the public can track it", async ({ page, adminPage, trackPage }) => {
    await adminPage.goto();
    await adminPage.createShipment({
      mode: "Air",
      clientName: "Acme Traders",
      consignee: "Globex Retail",
      sender,
      receiver,
      weight: "8",
      buyingRate: "1000",
      sellingRate: "1450",
    });

    await expect(adminPage.flashMessage).toHaveText(/^Shipment created\. Tracking number: GBIA/);
    const trackingNumber = (await adminPage.flashMessage.textContent())!.split(": ")[1];
    expect(trackingNumber).toMatch(TRACKING_NUMBER);

    const row = adminPage.shipmentRow(trackingNumber);
    await expect(row).toContainText("Air");
    await expect(row).toContainText("Ravi Sharma");
    await expect(row).toContainText("₹450"); // margin = selling - buying

    // The form resets for the next booking.
    await expect(page.getByPlaceholder("Client Name")).toHaveValue("");

    await page.context().clearCookies();
    await trackPage.goto(trackingNumber);
    await expect(trackPage.statusBadge).toHaveText("Booked");
    await expect(trackPage.result).toContainText("From: Mumbai");
  });

  test("a valid pincode auto-fills state and city", async ({ page, adminPage }) => {
    await adminPage.goto();
    const senderGroup = page.getByRole("group", { name: "Sender", exact: true });
    await senderGroup.getByPlaceholder("Pincode").fill("411001");

    await expect(senderGroup.getByText("Auto-filled from pincode")).toBeVisible();
    await expect(senderGroup.getByRole("combobox").nth(1)).toHaveValue("Maharashtra");
    await expect(senderGroup.getByRole("combobox").nth(2)).toHaveValue("Pune");
  });

  test("an unknown pincode asks for manual selection", async ({ page, adminPage }) => {
    await adminPage.goto();
    const receiverGroup = page.getByRole("group", { name: "Receiver", exact: true });
    await receiverGroup.getByPlaceholder("Pincode").fill("999999");
    await expect(receiverGroup.getByText("Pincode not found, please select manually")).toBeVisible();
    await expect(receiverGroup.getByRole("combobox").nth(2)).toBeDisabled();
  });

  test("updates a shipment's status through the table, recording location and note", async ({ adminApi, adminPage, anonApi }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    await adminPage.goto();

    await adminPage.changeStatus(trackingNumber, "Out for Delivery", { location: "Pune Hub", note: "With rider" });

    await expect(adminPage.shipmentRow(trackingNumber).locator(".status-badge")).toHaveText("Out for Delivery");
    const tracked = await (await anonApi.track(trackingNumber)).json();
    expect(tracked.statusHistory.at(-1)).toMatchObject({ status: "Out for Delivery", location: "Pune Hub", note: "With rider" });
  });

  test("can move a shipment back to Booked from the dropdown @known-bug", async ({ page, adminApi, adminPage }) => {
    test.fail(true, "BUG-01 (UI impact): the dropdown offers 'Booked' but the API rejects it, so the admin sees 'Failed to update status'");
    const { trackingNumber } = await adminApi.seedShipment();
    await adminApi.updateStatus(trackingNumber, { status: "In Transit" });
    await adminPage.goto();

    const alerts: string[] = [];
    page.on("dialog", (d) => d.type() === "alert" && alerts.push(d.message()));
    await adminPage.changeStatus(trackingNumber, "Booked");

    await expect(adminPage.shipmentRow(trackingNumber).locator(".status-badge")).toHaveText("Booked");
    expect(alerts).toEqual([]);
  });

  test("edits a shipment without changing its tracking number", async ({ page, adminApi, adminPage }) => {
    const { trackingNumber } = await adminApi.seedShipment({ consignee: "Old Consignee" });
    await adminPage.goto();

    await adminPage.shipmentRow(trackingNumber).getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("heading", { name: `Edit Shipment ${trackingNumber}` })).toBeVisible();
    await page.getByPlaceholder("Consignee").fill("New Consignee");
    await adminPage.submitShipment.click();

    await expect(adminPage.flashMessage).toHaveText(`Shipment ${trackingNumber} updated successfully.`);
    await expect(adminPage.shipmentRow(trackingNumber)).toContainText("New Consignee");
  });

  test("exports shipments to a dated Excel file", async ({ page, adminApi, adminPage }) => {
    await adminApi.seedShipment();
    await adminPage.goto();

    const downloadPromise = page.waitForEvent("download");
    await page.locator("section").filter({ hasText: "All Shipments" }).getByRole("button", { name: "Export to Excel" }).click();
    const download = await downloadPromise;

    const today = new Date().toISOString().slice(0, 10);
    expect(download.suggestedFilename()).toBe(`GoBetween_Shipments_${today}.xlsx`);
    const path = await download.path();
    const { size } = await import("node:fs").then((fs) => fs.statSync(path));
    expect(size).toBeGreaterThan(0);
  });

  test("adds an employee, then deletes them after confirming", async ({ page, adminPage }) => {
    const email = uniqueEmail("ui-staff");
    await adminPage.goto();
    const section = adminPage.employeesSection;

    await section.getByPlaceholder("Name").fill("Kiran Patel");
    await section.getByPlaceholder("Email").fill(email);
    await section.getByPlaceholder("Password").fill(STRONG_PASSWORD);
    await section.getByPlaceholder("Phone").fill("9000033333");
    await section.getByPlaceholder("Address").fill("Depot 3");
    await section.getByRole("button", { name: "Add Employee" }).click();

    const row = section.getByRole("row").filter({ hasText: email });
    await expect(row).toBeVisible();

    page.once("dialog", (d) => {
      expect(d.message()).toBe("Delete this employee account?");
      return d.accept();
    });
    await row.getByRole("button", { name: "Delete" }).click();
    await expect(row).toHaveCount(0);
  });

  test("dismissing the delete confirmation keeps the employee", async ({ page, adminApi, adminPage }) => {
    const email = uniqueEmail("keep");
    await adminApi.createEmployee({ name: "Keep Me", email, password: STRONG_PASSWORD, phone: "9000044444", address: "Depot" });
    await adminPage.goto();

    const row = adminPage.employeesSection.getByRole("row").filter({ hasText: email });
    page.once("dialog", (d) => d.dismiss());
    await row.getByRole("button", { name: "Delete" }).click();
    await expect(row).toBeVisible();
  });
});
