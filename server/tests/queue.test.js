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
    tokenFindOneAndUpdate: QueueToken.findOneAndUpdate,
    tokenFind: QueueToken.find,
    tokenUpdateMany: QueueToken.updateMany,
  };
  const serviceId = new mongoose.Types.ObjectId().toString();
  const service = { _id: serviceId, serviceName: "General Consultation", location: "Room 101", status: "Active" };
  const records = [];
  const counters = new Map();

  process.env.JWT_SECRET = "queue-api-test-secret";
  User.findById = async (id) => ({ _id: id, name: `Patient ${id}`, role: id === "admin-id" ? "admin" : "customer" });
  Service.findById = async (id) => (id === serviceId ? service : null);
  QueueCounter.findOneAndUpdate = async ({ queueDate }, update) => {
    const next = (counters.get(queueDate) || 0) + update.$inc.sequence;
    counters.set(queueDate, next);
    return { sequence: next };
  };
  QueueToken.create = async (values) => {
    const record = { _id: new mongoose.Types.ObjectId().toString(), ...values, async save() {} };
    records.push(record);
    return record;
  };
  QueueToken.updateMany = async (filter, update) => {
    const updated = records.filter((record) => Object.entries(filter).every(([key, value]) => {
      if (key === "status" && value && value.$in) return value.$in.includes(record.status);
      if (value && value.$lt !== undefined) return record[key] < value.$lt;
      return String(record[key]) === String(value);
    }));
    for (const record of updated) Object.assign(record, update.$set);
    return { modifiedCount: updated.length };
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
  QueueToken.findOneAndUpdate = async (filter, update, options = {}) => {
    const matches = (record) => Object.entries(filter).every(([key, value]) => {
      if (key === "status" && value && value.$in) return value.$in.includes(record.status);
      return String(record[key]) === String(value);
    });
    const candidates = records.filter(matches);
    if (options.sort) candidates.sort((left, right) => left.sequence - right.sequence);
    if (filter.status === "Waiting" && records.some((record) =>
      String(record.serviceId) === String(filter.serviceId)
      && String(record.queueDate) === String(filter.queueDate)
      && ["Called", "In Consultation"].includes(record.status))) {
      const error = new Error("another token is already active");
      error.code = 11000;
      throw error;
    }
    const record = candidates[0];
    if (record) Object.assign(record, update.$set);
    return record || null;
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

    const fourthRecord = records.find((record) => String(record._id) === issued[3].id);
    fourthRecord.status = "Completed";
    const rebookedToken = {
      ...fourthRecord,
      _id: new mongoose.Types.ObjectId().toString(),
      sequence: 5,
      status: "Waiting",
    };
    records.push(rebookedToken);
    const rebookedQueue = await request("patient-4", `/${serviceId}/queue`);
    assert.equal(rebookedQueue.data.myTokenId, rebookedToken._id);
    assert.equal(rebookedQueue.data.patientsAhead, 3);
    records.pop();
    fourthRecord.status = "Waiting";

    const repeated = await request("patient-4", `/${serviceId}/tokens`, "POST");
    assert.equal(repeated.response.status, 200);
    assert.equal(repeated.data.token.id, issued[3].id);
    assert.equal(records.length, 4);

    const denied = await request("patient-1", `/${serviceId}/queue/actions`, "POST", { action: "call-next" });
    assert.equal(denied.response.status, 403);

    const callAttempts = await Promise.all([
      request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "call-next" }),
      request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "call-next" }),
    ]);
    assert.deepEqual(callAttempts.map((item) => item.response.status).sort(), [200, 409]);
    const called = callAttempts.find((item) => item.response.status === 200);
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

    records.forEach((record) => { record.status = "Completed"; });
    const emptyQueue = await request("admin-id", `/${serviceId}/queue/actions`, "POST", { action: "call-next" });
    assert.equal(emptyQueue.response.status, 404);
    assert.equal(emptyQueue.data.message, "No waiting patients");
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    process.env.JWT_SECRET = originalSecret;
    User.findById = originals.userFindById;
    Service.findById = originals.serviceFindById;
    QueueCounter.findOneAndUpdate = originals.counterFindOneAndUpdate;
    QueueToken.create = originals.tokenCreate;
    QueueToken.findOne = originals.tokenFindOne;
    QueueToken.findOneAndUpdate = originals.tokenFindOneAndUpdate;
    QueueToken.find = originals.tokenFind;
    QueueToken.updateMany = originals.tokenUpdateMany;
  }
});
