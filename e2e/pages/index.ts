import { expect, Locator, Page } from "@playwright/test";

/** Top navigation bar, shared by every page. */
export class NavBar {
  readonly root: Locator;
  constructor(readonly page: Page) {
    this.root = page.getByRole("navigation");
  }
  link(name: string) {
    return this.root.getByRole("link", { name, exact: true });
  }
  get userInfo() {
    return this.root.locator(".user-info");
  }
  get logoutButton() {
    return this.root.getByRole("button", { name: "Logout" });
  }
}

export class LoginPage {
  constructor(readonly page: Page) {}
  get email() {
    return this.page.getByPlaceholder("Email");
  }
  get password() {
    return this.page.getByPlaceholder("Password");
  }
  get submit() {
    return this.page.getByRole("button", { name: "Login" });
  }
  get error() {
    return this.page.locator(".text-error");
  }

  async goto() {
    await this.page.goto("/login");
  }
  async login(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }
}

export class SignupPage {
  constructor(readonly page: Page) {}
  get submit() {
    return this.page.getByRole("button", { name: "Sign Up" });
  }
  get error() {
    return this.page.locator(".text-error");
  }

  async goto() {
    await this.page.goto("/signup");
  }
  async signUp(user: { name: string; email: string; password: string; phone: string; address: string; companyName?: string }) {
    await this.page.getByPlaceholder("Full Name").fill(user.name);
    await this.page.getByPlaceholder("Email").fill(user.email);
    await this.page.getByPlaceholder("Password").fill(user.password);
    await this.page.getByPlaceholder("Phone Number").fill(user.phone);
    await this.page.getByPlaceholder("Address").fill(user.address);
    if (user.companyName) await this.page.getByPlaceholder("Company Name (optional)").fill(user.companyName);
    await this.submit.click();
  }
}

export class TrackPage {
  constructor(readonly page: Page) {}
  get input() {
    return this.page.getByPlaceholder(/Enter tracking number/);
  }
  get trackButton() {
    return this.page.getByRole("button", { name: "Track" });
  }
  get error() {
    return this.page.locator(".text-error");
  }
  get result() {
    return this.page.locator(".card");
  }
  get statusBadge() {
    return this.result.locator(".status-badge");
  }
  get timelineItems() {
    return this.result.locator(".timeline-item");
  }

  async goto(trackingNumber?: string) {
    await this.page.goto(trackingNumber ? `/track/${trackingNumber}` : "/");
  }
  async track(trackingNumber: string) {
    await this.input.fill(trackingNumber);
    await this.trackButton.click();
  }
}

type Party = { name: string; phone: string; address: string; pincode: string; state: string; city: string };

export class AdminDashboardPage {
  constructor(readonly page: Page) {}
  get heading() {
    return this.page.getByRole("heading", { level: 1 });
  }
  get createForm() {
    return this.page.locator("form").filter({ has: this.page.getByRole("group", { name: "Booking Details" }) });
  }
  get submitShipment() {
    return this.page.getByRole("button", { name: /^(Create|Update) Shipment$/ });
  }
  get flashMessage() {
    return this.page.locator("section").first().locator("p > strong");
  }
  get shipmentsTable() {
    return this.page.locator("section").filter({ hasText: "All Shipments" }).getByRole("table");
  }
  get employeesSection() {
    return this.page.locator("section").filter({ has: this.page.getByRole("heading", { name: "Employees" }) });
  }

  async goto() {
    await this.page.goto("/admin");
    await expect(this.heading).toHaveText(/Admin Dashboard/);
  }

  shipmentRow(trackingNumber: string) {
    return this.shipmentsTable.getByRole("row").filter({ hasText: trackingNumber });
  }

  async fillParty(legend: "Sender" | "Receiver", party: Party) {
    const group = this.page.getByRole("group", { name: legend, exact: true });
    await group.getByPlaceholder("Name").fill(party.name);
    await group.getByPlaceholder("Phone Number").fill(party.phone);
    await group.getByPlaceholder("Address").fill(party.address);
    await group.getByPlaceholder("Pincode").fill(party.pincode);
    // Pincode auto-fill is mocked in tests; still pick explicitly so the test does not depend on it.
    await group.getByRole("combobox").nth(1).selectOption(party.state);
    await group.getByRole("combobox").nth(2).selectOption(party.city);
  }

  async createShipment(opts: { mode: "Road" | "Air" | "Sea"; clientName: string; consignee: string; sender: Party; receiver: Party; weight?: string; buyingRate?: string; sellingRate?: string }) {
    const booking = this.page.getByRole("group", { name: "Booking Details" });
    await booking.getByRole("combobox").selectOption(opts.mode);
    await booking.getByPlaceholder("Client Name").fill(opts.clientName);
    await booking.getByPlaceholder("Consignee").fill(opts.consignee);
    await this.fillParty("Sender", opts.sender);
    await this.fillParty("Receiver", opts.receiver);
    const pkg = this.page.getByRole("group", { name: "Package" });
    if (opts.weight) await pkg.getByPlaceholder("Weight").fill(opts.weight);
    if (opts.buyingRate) await pkg.getByPlaceholder("Buying Rate (₹)").fill(opts.buyingRate);
    if (opts.sellingRate) await pkg.getByPlaceholder("Selling Rate (₹)").fill(opts.sellingRate);
    await this.submitShipment.click();
  }

  /** Answers the two prompt() dialogs (location, note) the status dropdown opens. */
  async changeStatus(trackingNumber: string, status: string, answers: { location?: string; note?: string } = {}) {
    const replies = [answers.location ?? "", answers.note ?? ""];
    const onDialog = (d: import("@playwright/test").Dialog) =>
      d.type() === "prompt" ? d.accept(replies.shift() ?? "") : d.accept();
    this.page.on("dialog", onDialog);
    await this.shipmentRow(trackingNumber).getByRole("combobox").selectOption(status);
    return () => this.page.off("dialog", onDialog);
  }
}
