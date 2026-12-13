
const { getIndiaDate } = require("./indiaDate");

const TOKEN_COLLECTION = "queuetokens";
const COUNTER_COLLECTION = "queuecounters";

function sameIndexKeys(indexKeys, expectedKeys) {
  const keys = Object.entries(indexKeys || {});

  return (
    keys.length === expectedKeys.length &&
    expectedKeys.every(([key, value]) => indexKeys[key] === value)
  );
}

async function ensureCollection(db, name) {
  const exists = await db
    .listCollections({ name }, { nameOnly: true })
    .hasNext();

  if (!exists) {
    await db.createCollection(name);
  }
}

async function migrateTokenNumbers(db) {
  await ensureCollection(db, TOKEN_COLLECTION);
  await ensureCollection(db, COUNTER_COLLECTION);

  const tokens = db.collection(TOKEN_COLLECTION);
  const counters = db.collection(COUNTER_COLLECTION);

  // Remove only the obsolete unique counter index using dateKey.
  // The current application uses queueDate.
  if (
    typeof counters.indexes === "function" &&
    typeof counters.dropIndex === "function"
  ) {
    const existingCounterIndexes = await counters.indexes();

    for (const index of existingCounterIndexes) {
      const isObsoleteDateKeyIndex =
        index.unique &&
        sameIndexKeys(index.key, [
          ["serviceId", 1],
          ["dateKey", 1],
        ]);

      if (isObsoleteDateKeyIndex) {
        await counters.dropIndex(index.name);
        console.log(`Removed obsolete counter index: ${index.name}`);
      }
    }
  }

  const allTokens = await tokens
    .find({})
    .sort({ serviceId: 1, createdAt: 1, _id: 1 })
    .toArray();

  const queueCounters = new Map();
  const dateUpdates = [];

  for (const token of allTokens) {
    if (!token.queueDate) {
      if (
        !token.createdAt ||
        Number.isNaN(new Date(token.createdAt).getTime())
      ) {
        throw new Error(
          `Token ${token._id} has no valid createdAt date; queueDate cannot be migrated.`
        );
      }

      token.queueDate = getIndiaDate(token.createdAt);

      dateUpdates.push({
        updateOne: {
          filter: {
            _id: token._id,
            $or: [
              { queueDate: { $exists: false } },
              { queueDate: null },
              { queueDate: "" },
            ],
          },
          update: {
            $set: { queueDate: token.queueDate },
          },
        },
      });
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(token.queueDate)) {
      throw new Error(
        `Token ${token._id} has an invalid queueDate; expected YYYY-MM-DD.`
      );
    }

    const sequence = Number(token.sequence);

    if (!Number.isFinite(sequence)) {
      throw new Error(
        `Token ${token._id} has an invalid sequence; its daily counter cannot be seeded.`
      );
    }

    const counterKey = `${token.serviceId}:${token.queueDate}`;
    const currentCounter = queueCounters.get(counterKey);

    if (!currentCounter || sequence > currentCounter.sequence) {
      queueCounters.set(counterKey, {
        serviceId: token.serviceId,
        queueDate: token.queueDate,
        sequence,
      });
    }
  }

  // Update historical tokens without deleting any records.
  if (dateUpdates.length > 0) {
    await tokens.bulkWrite(dateUpdates);
  }

  // Seed one counter for each service and India calendar date.
  for (const counter of queueCounters.values()) {
    await counters.updateOne(
      {
        serviceId: counter.serviceId,
        queueDate: counter.queueDate,
      },
      {
        $max: { sequence: counter.sequence },
      },
      { upsert: true }
    );
  }

  const obsoleteCounters = await counters.deleteMany({
    $or: [
      { queueDate: { $exists: false } },
      { queueDate: null },
      { queueDate: "" },
    ],
  });
  if (obsoleteCounters.deletedCount > 0) {
    console.log(`Removed obsolete counters without queueDate: ${obsoleteCounters.deletedCount}`);
  }

  // Remove obsolete token indexes that do not include queueDate.
  const existingTokenIndexes = await tokens.indexes();

  const obsoleteKeys = [
    { serviceId: 1, sequence: 1 },
    { serviceId: 1, tokenNumber: 1 },
    { serviceId: 1, userId: 1 },
  ];

  for (const index of existingTokenIndexes) {
    const isObsoleteUniqueIndex =
      index.unique &&
      (
        Object.prototype.hasOwnProperty.call(index.key || {}, "dateKey") ||
        obsoleteKeys.some((keys) =>
          sameIndexKeys(index.key, Object.entries(keys))
        )
      );

    if (isObsoleteUniqueIndex) {
      await tokens.dropIndex(index.name);
      console.log(`Removed obsolete token index: ${index.name}`);
    }
  }

  // Daily sequence uniqueness per service.
  await tokens.createIndex(
    { serviceId: 1, queueDate: 1, sequence: 1 },
    { unique: true }
  );

  // Daily token number uniqueness per service.
  await tokens.createIndex(
    { serviceId: 1, queueDate: 1, tokenNumber: 1 },
    { unique: true }
  );

  // One active token per patient, service and date.
  await tokens.createIndex(
    { serviceId: 1, queueDate: 1, userId: 1 },
    {
      name: "serviceId_1_queueDate_1_userId_1_active",
      unique: true,
      partialFilterExpression: {
        status: { $in: ["Waiting", "Called", "In Consultation"] },
      },
    }
  );

  // Only one currently called or consulting token per service and date.
  await tokens.createIndex(
    { serviceId: 1, queueDate: 1 },
    {
      name: "serviceId_1_queueDate_1_called_active",
      unique: true,
      partialFilterExpression: {
        status: { $in: ["Called", "In Consultation"] },
      },
    }
  );

  // One daily counter per service.
  await counters.createIndex(
    { serviceId: 1, queueDate: 1 },
    { unique: true }
  );
}

module.exports = { migrateTokenNumbers };
