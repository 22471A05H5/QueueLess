const QueueCounter = require("../models/QueueCounter");

async function getNextSequence(serviceId, queueDate) {
  const filter = { serviceId, queueDate };
  const increment = { $inc: { sequence: 1 } };

  try {
    return await QueueCounter.findOneAndUpdate(filter, increment, {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    });
  } catch (error) {
    if (error.code !== 11000) throw error;

    const counter = await QueueCounter.findOneAndUpdate(filter, increment, {
      new: true,
      upsert: false,
    });
    if (!counter) throw error;
    return counter;
  }
}

module.exports = { getNextSequence };
