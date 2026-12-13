const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const mongoose = require("mongoose");
const { migrateTokenNumbers } = require("../utils/tokenMigration");

async function runMigration() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured before migrating tokens.");
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI);
    await migrateTokenNumbers(mongoose.connection.db);
  } finally {
    await mongoose.disconnect();
  }
}

runMigration().catch((error) => {
  console.error(`Token migration failed (${error.name}).`);
  process.exitCode = 1;
});
