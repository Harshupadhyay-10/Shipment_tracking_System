import { randomUUID } from "node:crypto";

export type Mode = "Air" | "Road" | "Sea";

/** Unique per call, so parallel tests never collide on the unique email index. */
export const uniqueEmail = (prefix = "user") => `${prefix}.${randomUUID().slice(0, 8)}@example.test`;

export const STRONG_PASSWORD = "Sup3r-Secret!";

export function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    name: "Test Customer",
    email: uniqueEmail("customer"),
    password: STRONG_PASSWORD,
    phone: "9876543210",
    address: "12 MG Road, Pune",
    companyName: "Acme Traders",
    ...overrides,
  };
}

export function makeParty(overrides: Record<string, unknown> = {}) {
  return {
    name: "Ravi Sharma",
    countryCode: "+91",
    phone: "9812345678",
    address: "Plot 4, Andheri East",
    city: "Mumbai",
    state: "Maharashtra",
    pincode: "400069",
    ...overrides,
  };
}

export function makeShipment(overrides: Record<string, unknown> = {}) {
  return {
    mode: "Road" as Mode,
    clientName: "Acme Traders",
    consignee: "Globex Retail",
    sender: makeParty(),
    receiver: makeParty({
      name: "Anita Rao",
      phone: "9900112233",
      address: "22 Residency Road",
      city: "Pune",
      state: "Maharashtra",
      pincode: "411001",
    }),
    packageDetails: {
      weight: 12.5,
      weightUnit: "kg",
      numberOfPackages: 3,
      buyingRate: 1500,
      sellingRate: 2100,
      description: "Machine parts",
    },
    ...overrides,
  };
}

/** GBI + mode letter + 8 chars from the unambiguous nanoid alphabet (no 0/1/I/O). */
export const TRACKING_NUMBER = /^GBI[ARS][2-9A-HJ-NP-Z]{8}$/;
