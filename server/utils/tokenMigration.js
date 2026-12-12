const ACTIVE_STATUSES = ["Waiting", "Called", "In Consultation"];

function tokenPrefix(tokenNumber) {
  const parts = String(tokenNumber || "Q-000").split("-");
  return parts.length > 1 ? parts.slice(0, -1).join("-") : "Q";
}

async function migrateTokenNumbers(connection) {
  const tokens = connection.collection("queuetokens");
  const counters = connection.collection("queuecounters");
  const migrations = connection.collection("queuelessmigrations");
  const migrationId = "service-token-numbers-v1";

  if (await migrations.findOne({ _id: migrationId })) return;

  const duplicateActive = await tokens.aggregate([
    { $match: { status: { $in: ACTIVE_STATUSES } } },
    { $group: { _id: { serviceId: "$serviceId", userId: "$userId" }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $limit: 1 },
  ]).toArray();
  if (duplicateActive.length > 0) {
    throw new Error(
      "Token migration found customers with multiple active tokens for one service. Resolve those records before restarting the server.",
    );
  }

  const indexList = await tokens.indexes().catch((error) => {
    if (error.codeName === "NamespaceNotFound") return [];
    throw error;
  });
  const obsoleteIndexNames = [
    "serviceId_1_dateKey_1_userId_1",
    "serviceId_1_dateKey_1_sequence_1",
  ];
  for (const index of indexList) {
    if (obsoleteIndexNames.includes(index.name)) {
      await tokens.dropIndex(index.name);
    }
  }

  const allTokens = await tokens.find({}).sort({ serviceId: 1, createdAt: 1, _id: 1 }).toArray();
  const byService = new Map();
  for (const token of allTokens) {
    const serviceId = String(token.serviceId);
    if (!byService.has(serviceId)) byService.set(serviceId, []);
    byService.get(serviceId).push(token);
  }

  const highestByService = new Map();
  for (const [serviceId, serviceTokens] of byService) {
    highestByService.set(
      serviceId,
      serviceTokens.reduce((highest, token) => Math.max(highest, Number(token.sequence) || 0), 0),
    );
  }

  const updates = [];
  for (const [serviceId, serviceTokens] of byService) {
    const reservedNumbers = new Set(serviceTokens.map((token) => token.tokenNumber));
    const usedNumbers = new Set();
    const usedSequences = new Set();
    let nextSequence = highestByService.get(serviceId);

    for (const token of serviceTokens) {
      const duplicateNumber = usedNumbers.has(token.tokenNumber);
      const duplicateSequence = usedSequences.has(Number(token.sequence));
      usedNumbers.add(token.tokenNumber);
      usedSequences.add(Number(token.sequence));

      if (!duplicateNumber && !duplicateSequence) continue;

      let candidateNumber;
      do {
        nextSequence += 1;
        candidateNumber = `${tokenPrefix(token.tokenNumber)}-${String(nextSequence).padStart(3, "0")}`;
      } while (reservedNumbers.has(candidateNumber) || usedNumbers.has(candidateNumber) || usedSequences.has(nextSequence));

      updates.push({
        updateOne: {
          filter: { _id: token._id },
          update: { $set: { sequence: nextSequence, tokenNumber: candidateNumber } },
        },
      });
      usedNumbers.add(candidateNumber);
      usedSequences.add(nextSequence);
      highestByService.set(serviceId, nextSequence);
    }
  }

  if (updates.length > 0) await tokens.bulkWrite(updates);

  for (const [serviceId, sequence] of highestByService) {
    await counters.updateOne(
      { serviceId: allTokens.find((token) => String(token.serviceId) === serviceId).serviceId, dateKey: "all" },
      { $max: { sequence } },
      { upsert: true },
    );
  }

  await tokens.createIndex({ serviceId: 1, sequence: 1 }, { unique: true });
  await tokens.createIndex({ serviceId: 1, tokenNumber: 1 }, { unique: true });
  await tokens.createIndex(
    { serviceId: 1, userId: 1 },
    {
      name: "serviceId_1_userId_1_active",
      unique: true,
      partialFilterExpression: { status: { $in: ACTIVE_STATUSES } },
    },
  );
  await migrations.insertOne({ _id: migrationId, completedAt: new Date() });
}

module.exports = { migrateTokenNumbers };
