import { APIRequestContext, APIResponse, expect, request } from "@playwright/test";
import { makeShipment, makeUser, STRONG_PASSWORD, uniqueEmail } from "./data";
import { SETUP_SECRET } from "./env";

export type Session = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "employee" | "customer";
  token: string;
};

/** Thin typed client over the GoBetween REST API, used for seeding and API tests. */
export class GoBetweenApi {
  constructor(
    readonly request: APIRequestContext,
    private token?: string,
  ) {}

  static async create(baseURL: string, token?: string) {
    return new GoBetweenApi(await request.newContext({ baseURL }), token);
  }

  withToken(token: string) {
    return new GoBetweenApi(this.request, token);
  }

  private get headers() {
    return this.token ? { Authorization: `Bearer ${this.token}` } : undefined;
  }

  register(body: Record<string, unknown> = makeUser()) {
    return this.request.post("auth/register", { data: body });
  }

  login(email: string, password: string) {
    return this.request.post("auth/login", { data: { email, password } });
  }

  setupAdmin(body: Record<string, unknown>) {
    return this.request.post("auth/setup-admin", { data: body });
  }

  createShipment(body: Record<string, unknown> = makeShipment()) {
    return this.request.post("shipments", { data: body, headers: this.headers });
  }

  listShipments() {
    return this.request.get("shipments", { headers: this.headers });
  }

  updateStatus(trackingNumber: string, body: { status: string; location?: string; note?: string }) {
    return this.request.patch(`shipments/${trackingNumber}/status`, { data: body, headers: this.headers });
  }

  updateDetails(trackingNumber: string, body: Record<string, unknown>) {
    return this.request.patch(`shipments/${trackingNumber}`, { data: body, headers: this.headers });
  }

  track(trackingNumber: string) {
    return this.request.get(`track/${trackingNumber}`);
  }

  createEmployee(body: Record<string, unknown>) {
    return this.request.post("employees", { data: body, headers: this.headers });
  }

  listEmployees() {
    return this.request.get("employees", { headers: this.headers });
  }

  deleteEmployee(id: string) {
    return this.request.delete(`employees/${id}`, { headers: this.headers });
  }

  listCustomers() {
    return this.request.get("users", { headers: this.headers });
  }

  /** Creates a shipment and returns its body, failing loudly if seeding breaks. */
  async seedShipment(overrides: Record<string, unknown> = {}) {
    const res = await this.createShipment(makeShipment(overrides));
    await expectStatus(res, 201);
    return res.json();
  }
}

export async function expectStatus(res: APIResponse, status: number) {
  // Include the body in the failure message: a bare "expected 201, got 500" hides the cause.
  expect(res.status(), `${res.url()} -> ${await res.text()}`).toBe(status);
}

/**
 * Creates the one-time admin, then an employee, then logs both in.
 * Uses exactly 3 rate-limited calls (setup-admin + 2 logins).
 */
export async function bootstrapRoles(baseURL: string) {
  const api = await GoBetweenApi.create(baseURL);
  const admin = { name: "E2E Admin", email: uniqueEmail("admin"), password: STRONG_PASSWORD, phone: "9000000001", address: "HQ" };
  await expectStatus(await api.setupAdmin({ ...admin, setupSecret: SETUP_SECRET }), 201);

  const adminLogin = await api.login(admin.email, admin.password);
  await expectStatus(adminLogin, 200);
  const adminSession: Session = await adminLogin.json();

  const employee = { name: "E2E Employee", email: uniqueEmail("employee"), password: STRONG_PASSWORD, phone: "9000000002", address: "Depot 1" };
  await expectStatus(await api.withToken(adminSession.token).createEmployee(employee), 201);

  const employeeLogin = await api.login(employee.email, employee.password);
  await expectStatus(employeeLogin, 200);
  const employeeSession: Session = await employeeLogin.json();

  await api.request.dispose();
  return { admin: { ...adminSession, password: admin.password }, employee: { ...employeeSession, password: employee.password } };
}
