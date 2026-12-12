const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Service = require("../models/Service");
const User = require("../models/User");
const serviceRoutes = require("../routes/services");

test("service APIs validate input and enforce customer/admin permissions", async () => {
  const originalSecret = process.env.JWT_SECRET;
  const originalUserFindById = User.findById;
  const originalServiceFind = Service.find;
  const originalServiceCreate = Service.create;
  const originalServiceFindById = Service.findById;
  const originalServiceFindByIdAndUpdate = Service.findByIdAndUpdate;
  const records = new Map();
  const activeId = new mongoose.Types.ObjectId().toString();
  const inactiveId = new mongoose.Types.ObjectId().toString();

  process.env.JWT_SECRET = "service-api-test-secret";
  records.set(activeId, {
    _id: activeId,
    serviceName: "Consultation",
    location: "Room 1",
    status: "Active",
  });
  records.set(inactiveId, {
    _id: inactiveId,
    serviceName: "Laboratory",
    location: "Room 2",
    status: "Inactive",
  });

  User.findById = async (id) => ({
    _id: id,
    role: id === "admin-id" ? "admin" : "customer",
  });
  Service.find = (filter = {}) => ({
    sort: async () => Array.from(records.values())
      .filter((service) => !filter.status || service.status === filter.status)
      .sort((left, right) => left.serviceName.localeCompare(right.serviceName)),
  });
  Service.create = async (values) => {
    const service = {
      _id: new mongoose.Types.ObjectId().toString(),
      ...values,
    };
    records.set(service._id, service);
    return service;
  };
  Service.findById = async (id) => {
    const service = records.get(id);
    if (!service) return null;
    return {
      ...service,
      async save() {
        records.set(id, this);
      },
    };
  };
  Service.findByIdAndUpdate = async (id, values) => {
    if (!records.has(id)) return null;
    const service = { ...records.get(id), ...values };
    records.set(id, service);
    return service;
  };

  const app = express();
  app.use(express.json());
  app.use("/api/services", serviceRoutes);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/services`;

  function authHeaders(role) {
    const userId = role === "admin" ? "admin-id" : "customer-id";
    return {
      Authorization: `Bearer ${jwt.sign({ userId }, process.env.JWT_SECRET)}`,
      "Content-Type": "application/json",
    };
  }

  async function request(path, { role, method = "GET", body } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: role ? authHeaders(role) : {},
      body: body == null ? undefined : JSON.stringify(body),
    });
    return { response, data: await response.json() };
  }

  try {
    const activeList = await request("/active", { role: "customer" });
    assert.equal(activeList.response.status, 200);
    assert.deepEqual(activeList.data.services.map((service) => service.serviceName), [
      "Consultation",
    ]);

    const unauthenticated = await request("/active");
    assert.equal(unauthenticated.response.status, 401);

    const deniedRequests = [
      request("/", { role: "customer" }),
      request("/", {
        role: "customer",
        method: "POST",
        body: { serviceName: "New service", location: "Room 3" },
      }),
      request(`/${activeId}`, {
        role: "customer",
        method: "PUT",
        body: { serviceName: "Changed", location: "Room 3", status: "Active" },
      }),
      request(`/${activeId}/status`, { role: "customer", method: "PATCH" }),
    ];
    for (const denied of await Promise.all(deniedRequests)) {
      assert.equal(denied.response.status, 403);
    }

    const invalidCreate = await request("/", {
      role: "admin",
      method: "POST",
      body: { serviceName: " ", location: "Room 3", status: "Paused" },
    });
    assert.equal(invalidCreate.response.status, 400);
    assert.equal(invalidCreate.data.errors.serviceName, "Service name is required.");
    assert.equal(invalidCreate.data.errors.status, "Status must be Active or Inactive.");

    const emptyCreate = await request("/", {
      role: "admin",
      method: "POST",
      body: null,
    });
    assert.equal(emptyCreate.response.status, 400);
    assert.equal(emptyCreate.data.errors.location, "Location is required.");

    const invalidId = await request("/not-an-id", {
      role: "admin",
      method: "PUT",
      body: { serviceName: "New", location: "Room 3", status: "Active" },
    });
    assert.equal(invalidId.response.status, 400);

    const adminList = await request("/", { role: "admin" });
    assert.equal(adminList.response.status, 200);
    assert.equal(adminList.data.services.length, 2);

    const created = await request("/", {
      role: "admin",
      method: "POST",
      body: { serviceName: "  Imaging  ", location: " Room 4 " },
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.data.service.serviceName, "Imaging");
    assert.equal(created.data.service.location, "Room 4");
    assert.equal(created.data.service.status, "Active");

    const updated = await request(`/${created.data.service._id}`, {
      role: "admin",
      method: "PUT",
      body: { serviceName: "Radiology", location: "Room 5", status: "Inactive" },
    });
    assert.equal(updated.response.status, 200);
    assert.equal(records.get(created.data.service._id).serviceName, "Radiology");

    const toggled = await request(`/${created.data.service._id}/status`, {
      role: "admin",
      method: "PATCH",
    });
    assert.equal(toggled.response.status, 200);
    assert.equal(toggled.data.service.status, "Active");
    assert.equal(records.get(created.data.service._id).serviceName, "Radiology");

    const refreshedActiveList = await request("/active", { role: "customer" });
    assert.deepEqual(
      refreshedActiveList.data.services.map((service) => service.serviceName),
      ["Consultation", "Radiology"],
    );
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    process.env.JWT_SECRET = originalSecret;
    User.findById = originalUserFindById;
    Service.find = originalServiceFind;
    Service.create = originalServiceCreate;
    Service.findById = originalServiceFindById;
    Service.findByIdAndUpdate = originalServiceFindByIdAndUpdate;
  }
});

test("service model requires trimmed names and restricts statuses", () => {
  const service = new Service({
    serviceName: "  Consultation  ",
    location: " Room 1 ",
  });
  assert.equal(service.serviceName, "Consultation");
  assert.equal(service.location, "Room 1");
  assert.equal(service.status, "Active");
  assert.equal(service.validateSync(), undefined);

  const invalid = new Service({
    serviceName: "",
    location: "",
    status: "Paused",
  });
  const error = invalid.validateSync();
  assert.ok(error.errors.serviceName);
  assert.ok(error.errors.location);
  assert.ok(error.errors.status);
});
