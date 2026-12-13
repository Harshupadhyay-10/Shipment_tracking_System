import { expectStatus } from "../../support/api";
import { STRONG_PASSWORD, uniqueEmail } from "../../support/data";
import { expect, test } from "../../support/fixtures";

const newEmployee = () => ({
  name: "Depot Staff",
  email: uniqueEmail("staff"),
  password: STRONG_PASSWORD,
  phone: "9000011111",
  address: "Depot 7",
});

test("admin can create, list and delete an employee who can then log in", async ({ adminApi, anonApi }) => {
  const employee = newEmployee();
  const created = await adminApi.createEmployee(employee);
  await expectStatus(created, 201);
  const { id, role } = await created.json();
  expect(role).toBe("employee");

  const listed = await (await adminApi.listEmployees()).json();
  expect(listed.map((e: { email: string }) => e.email)).toContain(employee.email);

  await expectStatus(await anonApi.login(employee.email, employee.password), 200);

  await expectStatus(await adminApi.deleteEmployee(id), 200);
  await expectStatus(await anonApi.login(employee.email, employee.password), 401);
});

test("rejects an employee with a short password", async ({ adminApi }) => {
  await expectStatus(await adminApi.createEmployee({ ...newEmployee(), password: "short" }), 400);
});

test("rejects an employee whose email is already registered", async ({ adminApi, customer }) => {
  await expectStatus(await adminApi.createEmployee({ ...newEmployee(), email: customer.email }), 400);
});

test("cannot delete a customer through the employee endpoint", async ({ adminApi, customer }) => {
  await expectStatus(await adminApi.deleteEmployee(customer.id), 404);
});

test("returns 404, not 500, for a malformed employee id @known-bug", async ({ adminApi }) => {
  test.fail(true, "BUG-05: a non-ObjectId id throws a Mongoose CastError, which surfaces as 500");
  await expectStatus(await adminApi.deleteEmployee("not-an-id"), 404);
});
