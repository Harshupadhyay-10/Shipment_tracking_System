import { expectStatus } from "../../support/api";
import { makeShipment, Mode, TRACKING_NUMBER } from "../../support/data";
import { expect, test } from "../../support/fixtures";

test.describe("POST /shipments", () => {
  for (const [mode, letter] of [["Air", "A"], ["Road", "R"], ["Sea", "S"]] as [Mode, string][]) {
    test(`${mode} shipment gets a GBI${letter}… tracking number`, async ({ employeeApi }) => {
      const shipment = await employeeApi.seedShipment({ mode });
      expect(shipment.trackingNumber).toMatch(TRACKING_NUMBER);
      expect(shipment.trackingNumber.startsWith(`GBI${letter}`)).toBe(true);
    });
  }

  test("starts as Booked with one history entry and records who created it", async ({ employeeApi, roles }) => {
    const shipment = await employeeApi.seedShipment();
    expect(shipment.currentStatus).toBe("Booked");
    expect(shipment.statusHistory).toHaveLength(1);
    expect(shipment.statusHistory[0]).toMatchObject({ status: "Booked", note: "Shipment created" });
    expect(shipment.createdBy).toMatchObject({ id: roles.employee.id, email: roles.employee.email });
  });

  test("issues unique tracking numbers", async ({ adminApi }) => {
    const created = await Promise.all(Array.from({ length: 10 }, () => adminApi.seedShipment()));
    const numbers = new Set(created.map((s) => s.trackingNumber));
    expect(numbers.size).toBe(10);
  });

  for (const field of ["sender", "receiver", "mode", "clientName", "consignee"]) {
    test(`rejects a missing ${field} with 400`, async ({ adminApi }) => {
      const res = await adminApi.createShipment(makeShipment({ [field]: undefined }));
      await expectStatus(res, 400);
    });
  }

  test("rejects an unknown transport mode with 400 @known-bug", async ({ adminApi }) => {
    test.fail(true, "BUG-04: an unknown mode passes validation, then Mongoose rejects it and the API returns 500");
    await expectStatus(await adminApi.createShipment(makeShipment({ mode: "Rail" })), 400);
  });
});

test.describe("GET /track/:trackingNumber (public)", () => {
  test("returns status and city-level route without logging in", async ({ adminApi, anonApi }) => {
    const created = await adminApi.seedShipment();
    const res = await anonApi.track(created.trackingNumber);
    await expectStatus(res, 200);

    const body = await res.json();
    expect(body).toMatchObject({
      trackingNumber: created.trackingNumber,
      currentStatus: "Booked",
      sender: { city: "Mumbai" },
      receiver: { city: "Pune" },
      packageDetails: { weight: 12.5, weightUnit: "kg", numberOfPackages: 3 },
    });
  });

  test("never leaks names, phones, addresses, rates or the creator", async ({ adminApi, anonApi }) => {
    // The README promises the public page shows "city-level location and status only".
    const created = await adminApi.seedShipment();
    const body = await (await anonApi.track(created.trackingNumber)).json();

    expect(Object.keys(body.sender)).toEqual(["city"]);
    expect(Object.keys(body.receiver)).toEqual(["city"]);
    expect(body.packageDetails).not.toHaveProperty("buyingRate");
    expect(body.packageDetails).not.toHaveProperty("sellingRate");
    for (const key of ["clientName", "consignee", "createdBy"]) expect(body).not.toHaveProperty(key);
  });

  test("returns 404 for an unknown tracking number", async ({ anonApi }) => {
    const res = await anonApi.track("GBIR22222222");
    await expectStatus(res, 404);
    expect((await res.json()).message).toBe("No shipment found with this tracking number");
  });
});

test.describe("PATCH /shipments/:trackingNumber/status", () => {
  test("walks a shipment through its lifecycle and keeps an ordered history", async ({ employeeApi, anonApi }) => {
    const { trackingNumber } = await employeeApi.seedShipment();
    const steps = ["Picked Up", "In Transit", "Out for Delivery", "Delivered"];

    for (const status of steps) {
      const res = await employeeApi.updateStatus(trackingNumber, { status, location: "Hub", note: `now ${status}` });
      await expectStatus(res, 200);
    }

    const tracked = await (await anonApi.track(trackingNumber)).json();
    expect(tracked.currentStatus).toBe("Delivered");
    expect(tracked.statusHistory.map((h: { status: string }) => h.status)).toEqual(["Booked", ...steps]);
  });

  test("can cancel a shipment", async ({ adminApi }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    const res = await adminApi.updateStatus(trackingNumber, { status: "Cancelled" });
    await expectStatus(res, 200);
    expect((await res.json()).currentStatus).toBe("Cancelled");
  });

  test("rejects an invalid status with 400", async ({ adminApi }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    await expectStatus(await adminApi.updateStatus(trackingNumber, { status: "Teleported" }), 400);
  });

  test("returns 404 for an unknown tracking number", async ({ adminApi }) => {
    await expectStatus(await adminApi.updateStatus("GBIR22222222", { status: "In Transit" }), 404);
  });

  test("accepts Booked, which the admin dashboard offers @known-bug", async ({ adminApi }) => {
    test.fail(true, "BUG-01: the controller's status allow-list still says 'Pending', so 'Booked' is rejected with 400");
    const { trackingNumber } = await adminApi.seedShipment();
    await adminApi.updateStatus(trackingNumber, { status: "In Transit" });
    await expectStatus(await adminApi.updateStatus(trackingNumber, { status: "Booked" }), 200);
  });

  test("rejects the retired 'Pending' status with 400, not 500 @known-bug", async ({ adminApi }) => {
    test.fail(true, "BUG-02: 'Pending' passes the allow-list but fails the Mongoose enum, so the API answers 500");
    const { trackingNumber } = await adminApi.seedShipment();
    await expectStatus(await adminApi.updateStatus(trackingNumber, { status: "Pending" }), 400);
  });
});

test.describe("PATCH /shipments/:trackingNumber (details)", () => {
  test("edits details without touching status history", async ({ adminApi }) => {
    const { trackingNumber } = await adminApi.seedShipment();
    await adminApi.updateStatus(trackingNumber, { status: "In Transit" });

    const res = await adminApi.updateDetails(trackingNumber, { consignee: "New Consignee Ltd", mode: "Air" });
    await expectStatus(res, 200);

    const body = await res.json();
    expect(body).toMatchObject({ consignee: "New Consignee Ltd", mode: "Air", currentStatus: "In Transit", trackingNumber });
    expect(body.statusHistory).toHaveLength(2);
  });

  test("returns 404 for an unknown tracking number", async ({ adminApi }) => {
    await expectStatus(await adminApi.updateDetails("GBIR22222222", { consignee: "x" }), 404);
  });
});
