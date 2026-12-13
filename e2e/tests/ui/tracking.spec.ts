import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../../support/ui";

test.describe("Public shipment tracking", () => {
  test("a customer tracks a shipment by number and sees status and route @mobile", async ({ adminApi, trackPage }) => {
    const { trackingNumber } = await adminApi.seedShipment({ mode: "Air" });

    await trackPage.goto();
    await trackPage.track(trackingNumber);

    await expect(trackPage.result.getByRole("heading", { level: 2 })).toHaveText(`Tracking Number: ${trackingNumber}`);
    await expect(trackPage.statusBadge).toHaveText("Booked");
    await expect(trackPage.result).toContainText("From: Mumbai");
    await expect(trackPage.result).toContainText("To: Pune");
    await expect(trackPage.result).toContainText("Weight: 12.5 kg");
    await expect(trackPage.result).toContainText("Packages: 3");
  });

  test("the emailed deep link /track/:number loads the result without a click @mobile", async ({ adminApi, trackPage }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    await trackPage.goto(trackingNumber);

    await expect(trackPage.input).toHaveValue(trackingNumber);
    await expect(trackPage.statusBadge).toHaveText("Booked");
  });

  test("the timeline lists status updates newest first, with location and note", async ({ adminApi, trackPage }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    await adminApi.updateStatus(trackingNumber, { status: "Picked Up", location: "Mumbai Hub" });
    await adminApi.updateStatus(trackingNumber, { status: "In Transit", location: "Lonavala", note: "On schedule" });

    await trackPage.goto(trackingNumber);

    await expect(trackPage.statusBadge).toHaveText("In Transit");
    await expect(trackPage.timelineItems).toHaveCount(3);
    await expect(trackPage.timelineItems.first()).toContainText("In Transit at Lonavala");
    await expect(trackPage.timelineItems.first()).toContainText("On schedule");
    await expect(trackPage.timelineItems.last()).toContainText("Booked");
  });

  test("an unknown tracking number shows a friendly not-found message", async ({ trackPage }) => {
    await trackPage.goto();
    await trackPage.track("GBIR22222222");
    await expect(trackPage.error).toHaveText("No shipment found with this tracking number");
    await expect(trackPage.result).toHaveCount(0);
  });

  test("whitespace around a pasted tracking number is ignored", async ({ adminApi, trackPage }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    await trackPage.goto();
    await trackPage.track(`  ${trackingNumber}  `);
    await expect(trackPage.statusBadge).toHaveText("Booked");
  });

  test("an empty search asks for a tracking number without calling the API", async ({ page, trackPage }) => {
    let apiCalls = 0;
    page.on("request", (r) => r.url().includes("/api/track/") && apiCalls++);

    await trackPage.goto();
    await trackPage.track("   ");

    await expect(trackPage.error).toHaveText("Please enter a tracking number");
    expect(apiCalls).toBe(0);
  });

  test("a server error shows a retry message instead of crashing", async ({ page, trackPage }) => {
    await page.route("**/api/track/**", (route) => route.fulfill({ status: 503, json: { message: "down" } }));
    await trackPage.goto();
    await trackPage.track("GBIR22222222");
    await expect(trackPage.error).toHaveText("Something went wrong. Please try again.");
  });

  test("the button shows a loading state while the request is in flight", async ({ page, adminApi, trackPage }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route("**/api/track/**", async (route) => {
      await gate;
      await route.continue();
    });

    await trackPage.goto();
    await trackPage.track(trackingNumber);
    await expect(page.getByRole("button", { name: "Tracking..." })).toBeDisabled();

    release();
    await expect(trackPage.statusBadge).toHaveText("Booked");
    await expect(trackPage.trackButton).toBeEnabled();
  });

  test("shows the transport mode once @known-bug", async ({ adminApi, trackPage }) => {
    test.fail(true, "BUG-06: TrackShipment.jsx renders the 'Mode:' line twice");
    const { trackingNumber } = await adminApi.seedShipment({ mode: "Sea" });
    await trackPage.goto(trackingNumber);
    await expect(trackPage.result.getByText("Mode:")).toHaveCount(1);
  });

});

test.describe("Accessibility (axe, WCAG 2.1 A/AA)", () => {
  const linkContrastBug =
    "BUG-07: the 'Sign up' / 'Login' link inside the muted helper text fails color-contrast and link-in-text-block (WCAG 1.4.1, 1.4.3)";
  const pages: { name: string; path: (tn: string) => string; ready: string; knownBug?: string }[] = [
    { name: "tracking result", path: (tn) => `/track/${tn}`, ready: ".status-badge" },
    { name: "login", path: () => "/login", ready: "form", knownBug: linkContrastBug },
    { name: "signup", path: () => "/signup", ready: "form", knownBug: linkContrastBug },
  ];

  for (const { name, path, ready, knownBug } of pages) {
    test(`the ${name} page has no serious or critical violations @a11y${knownBug ? " @known-bug" : ""}`, async ({ page, adminApi }, testInfo) => {
      test.fail(!!knownBug, knownBug);
      const { trackingNumber } = await adminApi.seedShipment();
      await page.goto(path(trackingNumber));
      await expect(page.locator(ready)).toBeVisible();

      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      await testInfo.attach("axe-violations.json", { body: JSON.stringify(results.violations, null, 2), contentType: "application/json" });

      const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(blocking.map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length}x, e.g. ${v.nodes[0].target})`)).toEqual([]);
    });
  }
});
