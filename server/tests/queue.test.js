const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const QueueCounter = require("../models/QueueCounter");
const QueueToken = require("../models/QueueToken");
const Service = require("../models/Service");
const User = require("../models/User");
const serviceRoutes = require("../routes/services");

test("queue tokens stay waiting until admin transitions them and expose no patient details", async () => {
  const originalSecret = process.env.JWT_SECRET;
  const originals = {
    userFindById: User.findById,
    serviceFindById: Service.findById,
    counterFindOneAndUpdate: QueueCounter.findOneAndUpdate,
    tokenCreate: QueueToken.create,
    tokenFindOne: QueueToken.findOne,
    tokenFind: QueueToken.find,
  };
  const serviceId = new mongoose.Types.ObjectId().toString();
  const service = { _id: serviceId, serviceName: "General Consultation", location: "Room 101", status: "Active" };
  const records = [];
  const counters = new Map();

  process.env.JWT_SECRET = "queue-api-test-secret";
  User.findById = async (id) => ({ _id: id, name: `Patient ${id}`, role: id === "admin-id" ? "admin" : "customer" });
  Service.findById = async (id) => (id === serviceId ? service : null);
  QueueCounter.findOneAndUpdate = async ({ dateKey }, update) => {
    const next = (counters.get(dateKey) || 0) + update.$inc.sequence;
    counters.set(dateKey, next);
    return { sequence: next };
  };
  QueueToken.create = async (values) => {
    const record = { _id: new mongoose.Types.ObjectId().toString(), ...values, async save() {} };
    records.push(record);
    return record;
  };
  QueueToken.findOne = (filter) => {
    const matches = (record) => Object.entries(filter).every(([key, value]) => {
      if (key === "status" && value && value.$in) return value.$in.includes(record.status);
      return String(record[key]) === String(value);
    });
    const result = Promise.resolve(records.find(matches) || null);
    result.sort = async () => records.filter(matches).sort((left, right) => left.sequence - right.sequence)[0] || null;
    return result;
  };
  QueueToken.find = (filter) => ({
    sort: async () => records.filter((record) => Object.entries(filter).every(([key, value]) => String(record[key]) === String(value)))
      .sort((left, right) => left.sequence - right.sequence),
  });

  const app = express();
  app.use(express.json());
  app.use("/api/services", serviceRoutes);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/services`;

  function headers(userId) {
    return {
      Authorization: `Bearer ${jwt.sign({ userId }, process.env.JWT_SECRET)}`,
      "Content-Type": "application/json",
    };
  }

  async function request(userId, path, method = "GET", body) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: headers(userId),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { response, data: await response.json() };
  }

  try {
    const issued = [];
    for (let index = 1; index <= 4; index += 1) {
      const created = await request(`patient-${index}`, `/${serviceId}/tokens`, "POST");
      assert.equal(created.response.status, 201);
      issued.push(created.data.token);
    }
    assert.deepEqual(issued.map((item) => item.tokenNumber), ["GC-001", "GC-002", "GC-003", "GC-004"]);
    assert.ok(issued.every((item) => item.status === "Waiting"));

    const liveQueue = await request("patient-4", `/${serviceId}/queue`);
    assert.equal(liveQueue.response.status, 200);
    assert.equal(liveQueue.data.patientsAhead, 3);
    assert.equal(liveQueue.data.currentToken, null);
    assert.equal(liveQueue.data.myTokenId, issued[3].id);
    assert.equal(JSON.stringify(liveQueue.data).includes("Patient 1"), false);

    const repeated = await request("patient-4", `/${serviceId}/tokens`, "POST");
    assert.equal(repeated.response.status, 200);
    assert.equal(repeated.data.token.id, issued[3].id);
    assert.equal(records.length, 4);

    const denied = await request("patient-1", `/${serviceId}/queue/actions`, "POST", { action: "call-next" });
    assert.equal(denied.response.status, 403);

    const called = await request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "call-next" });
    assert.equal(called.response.status, 200);
    assert.equal(called.data.token.tokenNumber, "GC-001");
    assert.equal(called.data.token.status, "Called");

    const started = await request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "start", tokenId: issued[0].id });
    assert.equal(started.data.token.status, "In Consultation");
    const completed = await request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "complete", tokenId: issued[0].id });
    assert.equal(completed.data.token.status, "Completed");

    const nextCalled = await request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "call-next" });
    assert.equal(nextCalled.data.token.tokenNumber, "GC-002");
    const skipped = await request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "skip", tokenId: issued[1].id });
    assert.equal(skipped.data.token.status, "Skipped");
    const recalled = await request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "recall", tokenId: issued[1].id });
    assert.equal(recalled.data.token.status, "Called");
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    process.env.JWT_SECRET = originalSecret;
    User.findById = originals.userFindById;
    Service.findById = originals.serviceFindById;
    QueueCounter.findOneAndUpdate = originals.counterFindOneAndUpdate;
    QueueToken.create = originals.tokenCreate;
    QueueToken.findOne = originals.tokenFindOne;
    QueueToken.find = originals.tokenFind;
  }
});
