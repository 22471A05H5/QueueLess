const QueueToken = require("../models/QueueToken");
const { getIndiaDate } = require("./indiaDate");

async function expirePreviousDayTokens(today = getIndiaDate()) {
  await QueueToken.updateMany(
    {
      queueDate: { $lt: today },
      status: { $in: ["Waiting", "Called"] },
    },
    { $set: { status: "Expired" } },
  );
}

module.exports = { expirePreviousDayTokens };
