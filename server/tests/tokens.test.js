const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const QueueCounter = require("../models/QueueCounter");
const QueueToken = require("../models/QueueToken");
const Service = require("../models/Service");
const User = require("../models/User");
const tokenRoutes = require("../routes/tokens");
const { migrateTokenNumbers } = require("../utils/tokenMigration");

test("customer token APIs enforce ownership, status, queue positions and privacy", async () => {
  const originalSecret = process.env.JWT_SECRET;
  const originals = {
    userFindById: User.findById,
    serviceFindById: Service.findById,
    counterFindOneAndUpdate: QueueCounter.findOneAndUpdate,
    tokenFindOne: QueueToken.findOne,
    tokenFindOneAndUpdate: QueueToken.findOneAndUpdate,
    tokenFind: QueueToken.find,
    tokenCreate: QueueToken.create,
    tokenCountDocuments: QueueToken.countDocuments,
  };
  const serviceId = new mongoose.Types.ObjectId().toString();
  const service = {
    _id: serviceId,
    serviceName: "General Consultation",
    location: "Room 1",
    status: "Active",
  };
  const records = [];
  let counter = 0;
  let createCalls = 0;
  let patientCPrechecks = 0;
  let releasePatientCPrechecks;
  const patientCPrecheckBarrier = new Promise((resolve) => {
    releasePatientCPrechecks = resolve;
  });

  process.env.JWT_SECRET = "customer-token-test-secret";
  User.findById = async (id) => ({
    _id: id,
    role: id === "admin-id" ? "admin" : "customer",
  });
  Service.findById = async (id) => (String(id) === serviceId ? service : null);
  QueueCounter.findOneAndUpdate = async () => ({ sequence: ++counter });

  function matches(record, filter) {
    return Object.entries(filter).every(([key, value]) => {
      if (key === "status" && value && value.$in) return value.$in.includes(record.status);
      if (value && value.$lt !== undefined) return record[key] < value.$lt;
      return String(record[key]) === String(value);
    });
  }

  QueueToken.findOne = (filter) => {
    const result = (async () => {
      if (String(filter.userId) === "patient-c") {
        patientCPrechecks += 1;
        if (patientCPrechecks === 2) releasePatientCPrechecks();
        await patientCPrecheckBarrier;
      }
      return records.find((item) => matches(item, filter)) || null;
    })();
    result.select = async () => result;
    return result;
  };
  QueueToken.findOneAndUpdate = (filter, update) => {
    const record = records.find((item) => matches(item, filter));
    if (record) Object.assign(record, update.$set);
    return {
      populate: async () => record ? { ...record, serviceId: service } : null,
    };
  };
  QueueToken.find = (filter) => ({
    sort() {
      return {
        populate: async () => records
          .filter((record) => matches(record, filter))
          .sort((left, right) => right.createdAt - left.createdAt)
          .map((record) => ({ ...record, serviceId: service })),
      };
    },
  });
  QueueToken.countDocuments = async (filter) => records.filter((record) => matches(record, filter)).length;
  QueueToken.create = async (values) => {
    createCalls += 1;
    if (records.some((record) =>
      String(record.serviceId) === String(values.serviceId)
      && String(record.userId) === String(values.userId)
      && ["Waiting", "Called", "In Consultation"].includes(record.status))) {
      const error = new Error("duplicate active token");
      error.code = 11000;
      throw error;
    }

    const record = {
      _id: new mongoose.Types.ObjectId().toString(),
      ...values,
      createdAt: new Date(),
    };
    records.push(record);
    return record;
  };

  const app = express();
  app.use(express.json());
  app.use("/api/tokens", tokenRoutes);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/tokens`;

  function authHeaders(userId) {
    return {
      Authorization: `Bearer ${jwt.sign({ userId }, process.env.JWT_SECRET)}`,
      "Content-Type": "application/json",
    };
  }

  async function request(userId, path, method = "GET", body) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: userId ? authHeaders(userId) : {},
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { response, data: await response.json() };
  }

  try {
    const noLogin = await request(null, "/my/current");
    assert.equal(noLogin.response.status, 401);

    const adminDenied = await request("admin-id", "/my/current");
    assert.equal(adminDenied.response.status, 403);

    const invalidServiceId = await request("patient-a", "/", "POST", { serviceId: "bad-id" });
    assert.equal(invalidServiceId.response.status, 400);

    const inactiveServiceId = new mongoose.Types.ObjectId().toString();
    Service.findById = async (id) => (
      String(id) === inactiveServiceId ? { ...service, _id: inactiveServiceId, status: "Inactive" } : service
    );
    const inactive = await request("patient-a", "/", "POST", { serviceId: inactiveServiceId });
    assert.equal(inactive.response.status, 404);
    Service.findById = async (id) => (String(id) === serviceId ? service : null);

    const first = await request("patient-a", "/", "POST", { serviceId });
    const second = await request("patient-b", "/", "POST", { serviceId });
    assert.equal(first.response.status, 201);
    assert.equal(first.data.token.tokenNumber, "GC-001");
    assert.equal(second.data.token.tokenNumber, "GC-002");

    const duplicate = await request("patient-a", "/", "POST", { serviceId });
    assert.equal(duplicate.response.status, 409);

    const currentB = await request("patient-b", "/my/current");
    assert.equal(currentB.response.status, 200);
    assert.equal(currentB.data.tokens.length, 1);
    assert.equal(currentB.data.tokens[0].position, 2);
    assert.equal(currentB.data.tokens[0].peopleAhead, 1);
    assert.equal(currentB.data.tokens[0].currentlyServing, null);
    assert.equal(JSON.stringify(currentB.data).includes("patient-a"), false);

    const invalidTokenId = await request("patient-a", "/not-an-id/cancel", "PATCH");
    assert.equal(invalidTokenId.response.status, 400);
    const otherOwner = await request("patient-b", `/${first.data.token.id}/cancel`, "PATCH");
    assert.equal(otherOwner.response.status, 404);

    const cancelled = await request("patient-a", `/${first.data.token.id}/cancel`, "PATCH");
    assert.equal(cancelled.response.status, 200);
    assert.equal(cancelled.data.token.status, "Cancelled");
    const cancelAgain = await request("patient-a", `/${first.data.token.id}/cancel`, "PATCH");
    assert.equal(cancelAgain.response.status, 409);

    const currentBAfterCancel = await request("patient-b", "/my/current");
    assert.equal(currentBAfterCancel.data.tokens[0].position, 1);
    assert.equal(currentBAfterCancel.data.tokens[0].peopleAhead, 0);

    const historyA = await request("patient-a", "/my/history");
    assert.equal(historyA.response.status, 200);
    assert.equal(historyA.data.tokens.length, 1);
    assert.equal(historyA.data.tokens[0].status, "Cancelled");
    assert.equal(historyA.data.tokens[0].service.serviceName, "General Consultation");

    const token = records.find((item) => String(item._id) === second.data.token.id);
    token.status = "Called";
    const calledCancel = await request("patient-b", `/${token._id}/cancel`, "PATCH");
    assert.equal(calledCancel.response.status, 409);

    const issuedBeforeRace = createCalls;
    const concurrent = await Promise.all([
      request("patient-c", "/", "POST", { serviceId }),
      request("patient-c", "/", "POST", { serviceId }),
    ]);
    assert.deepEqual(concurrent.map((item) => item.response.status).sort(), [201, 409]);
    assert.equal(createCalls, issuedBeforeRace + 2);

    const differentCustomers = await Promise.all([
      request("patient-d", "/", "POST", { serviceId }),
      request("patient-e", "/", "POST", { serviceId }),
    ]);
    assert.ok(differentCustomers.every((item) => item.response.status === 201));
    assert.notEqual(
      differentCustomers[0].data.token.tokenNumber,
      differentCustomers[1].data.token.tokenNumber,
    );
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    process.env.JWT_SECRET = originalSecret;
    User.findById = originals.userFindById;
    Service.findById = originals.serviceFindById;
    QueueCounter.findOneAndUpdate = originals.counterFindOneAndUpdate;
    QueueToken.findOne = originals.tokenFindOne;
    QueueToken.findOneAndUpdate = originals.tokenFindOneAndUpdate;
    QueueToken.find = originals.tokenFind;
    QueueToken.create = originals.tokenCreate;
    QueueToken.countDocuments = originals.tokenCountDocuments;
  }
});

test("token migration renumbers only historical duplicates and advances counters", async () => {
  const serviceId = new mongoose.Types.ObjectId();
  const documents = [
    { _id: "old", serviceId, userId: "one", sequence: 1, tokenNumber: "GC-001", status: "Completed", createdAt: new Date("2026-01-01") },
    { _id: "duplicate", serviceId, userId: "two", sequence: 1, tokenNumber: "GC-001", status: "Cancelled", createdAt: new Date("2026-01-02") },
    { _id: "later", serviceId, userId: "three", sequence: 2, tokenNumber: "GC-002", status: "Waiting", createdAt: new Date("2026-01-03") },
  ];
  const writtenUpdates = [];
  const createdIndexes = [];
  const counterUpdates = [];
  const migrations = new Set();
  const tokenCollection = {
    aggregate: () => ({ toArray: async () => [] }),
    indexes: async () => [
      { name: "_id_" },
      { name: "serviceId_1_dateKey_1_userId_1" },
      { name: "serviceId_1_dateKey_1_sequence_1" },
    ],
    dropIndex: async () => {},
    find: () => ({
      sort: () => ({ toArray: async () => documents }),
    }),
    bulkWrite: async (operations) => {
      writtenUpdates.push(...operations);
      for (const { updateOne } of operations) {
        const document = documents.find((item) => item._id === updateOne.filter._id);
        Object.assign(document, updateOne.update.$set);
      }
    },
    createIndex: async (keys, options) => {
      createdIndexes.push({ keys, options });
    },
  };
  const connection = {
    collection(name) {
      if (name === "queuetokens") return tokenCollection;
      if (name === "queuecounters") {
        return { updateOne: async (filter, update, options) => counterUpdates.push({ filter, update, options }) };
      }
      return {
        findOne: async ({ _id }) => (migrations.has(_id) ? { _id } : null),
        insertOne: async (document) => migrations.add(document._id),
      };
    },
  };

  await migrateTokenNumbers(connection);

  assert.equal(writtenUpdates.length, 1);
  assert.equal(documents[0].tokenNumber, "GC-001");
  assert.equal(documents[1].tokenNumber, "GC-003");
  assert.equal(documents[1].sequence, 3);
  assert.equal(documents[1].status, "Cancelled");
  assert.equal(documents[2].tokenNumber, "GC-002");
  assert.equal(counterUpdates[0].update.$max.sequence, 3);
  assert.equal(createdIndexes.length, 3);
  assert.ok(migrations.has("service-token-numbers-v1"));
});

test("QueueToken schema allows cancellation and enforces per-service uniqueness indexes", () => {
  const token = new QueueToken({
    serviceId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    dateKey: "2026-12-12",
    sequence: 1,
    tokenNumber: "Q-001",
    status: "Cancelled",
  });
  assert.equal(token.validateSync(), undefined);

  const indexes = QueueToken.schema.indexes();
  assert.ok(indexes.some(([keys, options]) =>
    keys.serviceId === 1 && keys.sequence === 1 && options.unique));
  assert.ok(indexes.some(([keys, options]) =>
    keys.serviceId === 1 && keys.tokenNumber === 1 && options.unique));
  assert.ok(indexes.some(([keys, options]) =>
    keys.serviceId === 1
      && keys.userId === 1
      && options.unique
      && options.partialFilterExpression.status.$in.includes("Waiting")));
});
