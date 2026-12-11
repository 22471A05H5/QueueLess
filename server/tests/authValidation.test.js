const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const bcrypt = require("bcrypt");
const authRoutes = require("../routes/auth");
const dashboardRoutes = require("../routes/dashboard");
const User = require("../models/User");
const {
  validateLogin,
  validateRegistration,
} = require("../utils/authValidation");

test("registration trims values and normalizes email", () => {
  const result = validateRegistration({
    name: "  Clinic Customer ",
    email: " CUSTOMER@example.com ",
    password: "secret1",
    role: "admin",
  });

  assert.deepEqual(result.errors, {});
  assert.equal(result.name, "Clinic Customer");
  assert.equal(result.email, "customer@example.com");
  assert.equal(result.password, "secret1");
  assert.equal(Object.hasOwn(result, "role"), false);
});

test("registration reports required fields, invalid email and short password", () => {
  const result = validateRegistration({
    name: " ",
    email: "not-an-email",
    password: "123",
  });

  assert.equal(result.errors.name, "Name is required.");
  assert.equal(result.errors.email, "Enter a valid email address.");
  assert.equal(result.errors.password, "Password must be at least 6 characters.");
});

test("login requires a valid email and a password", () => {
  const result = validateLogin({ email: "bad", password: "" });

  assert.equal(result.errors.email, "Enter a valid email address.");
  assert.equal(result.errors.password, "Password is required.");
});

test("bcrypt hashes passwords and verifies the original value", async () => {
  const hash = await bcrypt.hash("secret1", 10);

  assert.notEqual(hash, "secret1");
  assert.equal(await bcrypt.compare("secret1", hash), true);
  assert.equal(await bcrypt.compare("wrong-password", hash), false);
});

test("user accounts default to customer role", () => {
  const user = new User({
    name: "Clinic Customer",
    email: "customer@example.com",
    password: "secret1",
  });

  assert.equal(user.role, "customer");
});

test("auth endpoints return field validation errors without a database", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const registration = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "", email: "bad", password: "123" }),
    });
    const registrationBody = await registration.json();
    assert.equal(registration.status, 400);
    assert.equal(registrationBody.errors.name, "Name is required.");
    assert.equal(registrationBody.errors.email, "Enter a valid email address.");
    assert.equal(
      registrationBody.errors.password,
      "Password must be at least 6 characters.",
    );

    const dashboard = await fetch(`${baseUrl}/api/dashboard/admin`);
    const dashboardBody = await dashboard.json();
    assert.equal(dashboard.status, 401);
    assert.equal(dashboardBody.message, "Please log in to continue.");
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
