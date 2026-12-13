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
const { getIndiaDate } = require("../utils/indiaDate");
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
    tokenUpdateMany: QueueToken.updateMany,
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
  QueueToken.updateMany = async (filter, update) => {
    const updated = records.filter((record) => matches(record, filter));
    for (const record of updated) Object.assign(record, update.$set);
    return { modifiedCount: updated.length };
  };
  QueueToken.create = async (values) => {
    createCalls += 1;
    if (records.some((record) =>
      String(record.serviceId) === String(values.serviceId)
      && String(record.userId) === String(values.userId)
      && String(record.queueDate) === String(values.queueDate)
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

    records.push({
      _id: new mongoose.Types.ObjectId().toString(),
      serviceId,
      userId: "patient-a",
      queueDate: "2020-01-01",
      sequence: 3,
      tokenNumber: "GC-003",
      status: "Waiting",
      createdAt: new Date("2020-01-01T00:00:00.000Z"),
    });
    const historyAfterExpiry = await request("patient-a", "/my/history");
    const expiredToken = historyAfterExpiry.data.tokens.find((item) => item.tokenNumber === "GC-003");
    assert.equal(expiredToken.status, "Expired");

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
    QueueToken.updateMany = originals.tokenUpdateMany;
  }
});

test("token migration preserves records, derives India dates and seeds daily counters", async () => {
  const serviceId = new mongoose.Types.ObjectId();
  const documents = [
    { _id: "old", serviceId, userId: "one", sequence: 1, tokenNumber: "GC-001", status: "Completed", createdAt: new Date("2026-01-01T19:00:00.000Z") },
    { _id: "next-day", serviceId, userId: "two", sequence: 1, tokenNumber: "GC-001", status: "Waiting", createdAt: new Date("2026-01-02T19:00:00.000Z") },
  ];
  const writtenUpdates = [];
  const createdIndexes = [];
  const createdCounterIndexes = [];
  const droppedIndexes = [];
  const deletedCounters = [];
  const deletedCounterCounts = [];
  const counterUpdates = [];
  const existingIndexes = [
    { name: "_id_", key: { _id: 1 } },
    { name: "serviceId_1_dateKey_1_userId_1", key: { serviceId: 1, dateKey: 1, userId: 1 }, unique: true },
    { name: "legacy_sequence", key: { serviceId: 1, sequence: 1 }, unique: true },
    { name: "legacy_token_number", key: { serviceId: 1, tokenNumber: 1 }, unique: true },
    { name: "legacy_active_user", key: { serviceId: 1, userId: 1 }, unique: true },
  ];
  const obsoleteCounterRecords = [{ serviceId, dateKey: "all", sequence: 2 }];
  const tokenCollection = {
    indexes: async () => existingIndexes,
    dropIndex: async (name) => {
      droppedIndexes.push(name);
      const index = existingIndexes.findIndex((item) => item.name === name);
      if (index >= 0) existingIndexes.splice(index, 1);
    },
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
      existingIndexes.push({
        name: options.name || Object.keys(keys).map((key) => `${key}_1`).join("_"),
        key: keys,
        unique: options.unique,
      });
    },
  };
  const connection = {
    listCollections: () => ({ hasNext: async () => true }),
    createCollection: async () => {},
    collection(name) {
      if (name === "queuetokens") return tokenCollection;
      if (name === "queuecounters") {
        return {
          updateOne: async (filter, update, options) => counterUpdates.push({ filter, update, options }),
          deleteMany: async (filter) => {
            deletedCounters.push(filter);
            const deletedCount = obsoleteCounterRecords.length;
            obsoleteCounterRecords.length = 0;
            deletedCounterCounts.push(deletedCount);
            return { deletedCount };
          },
          createIndex: async (keys, options) => createdCounterIndexes.push({ keys, options }),
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  };

  await migrateTokenNumbers(connection);
  await migrateTokenNumbers(connection);

  assert.equal(writtenUpdates.length, 2);
  assert.equal(documents[0].queueDate, "2026-01-02");
  assert.equal(documents[1].queueDate, "2026-01-03");
  assert.deepEqual(documents.map(({ userId, tokenNumber, status, sequence }) =>
    ({ userId, tokenNumber, status, sequence })), [
    { userId: "one", tokenNumber: "GC-001", status: "Completed", sequence: 1 },
    { userId: "two", tokenNumber: "GC-001", status: "Waiting", sequence: 1 },
  ]);
  assert.equal(counterUpdates.length, 4);
  assert.ok(counterUpdates.every((item) => item.update.$max.sequence === 1));
  assert.deepEqual(droppedIndexes.sort(), [
    "legacy_active_user",
    "legacy_sequence",
    "legacy_token_number",
    "serviceId_1_dateKey_1_userId_1",
  ]);
  assert.equal(deletedCounters.length, 2);
  assert.deepEqual(deletedCounterCounts, [1, 0]);
  assert.ok(createdIndexes.some(({ keys, options }) =>
    keys.serviceId === 1 && keys.queueDate === 1 && keys.tokenNumber === 1 && options.unique));
  assert.ok(createdIndexes.some(({ keys, options }) =>
    keys.serviceId === 1 && keys.queueDate === 1 && options.unique));
  assert.equal(createdCounterIndexes.length, 2);
});

test("India date helper handles the local midnight boundary", () => {
  assert.equal(getIndiaDate(new Date("2026-12-12T18:29:59.000Z")), "2026-12-12");
  assert.equal(getIndiaDate(new Date("2026-12-12T18:30:00.000Z")), "2026-12-13");
  assert.equal(getIndiaDate(new Date("2026-12-12T19:00:00.000Z")), "2026-12-13");
});

test("QueueToken schema allows Expired and has daily uniqueness indexes", () => {
  const token = new QueueToken({
    serviceId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    queueDate: "2026-12-12",
    sequence: 1,
    tokenNumber: "Q-001",
    status: "Expired",
  });
  assert.equal(token.validateSync(), undefined);

  const indexes = QueueToken.schema.indexes();
  assert.ok(indexes.some(([keys, options]) =>
    keys.serviceId === 1 && keys.queueDate === 1 && keys.sequence === 1 && options.unique));
  assert.ok(indexes.some(([keys, options]) =>
    keys.serviceId === 1 && keys.queueDate === 1 && keys.tokenNumber === 1 && options.unique));
  assert.ok(indexes.some(([keys, options]) =>
    keys.serviceId === 1
      && keys.queueDate === 1
      && keys.userId === 1
      && options.unique
      && options.partialFilterExpression.status.$in.includes("Waiting")));
  assert.ok(indexes.some(([keys, options]) =>
    keys.serviceId === 1
      && keys.queueDate === 1
      && options.unique
      && options.partialFilterExpression
      && options.partialFilterExpression.status.$in.includes("Called")));
});
