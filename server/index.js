
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, ".env") });

const dns = require("node:dns");

// Use public DNS only when enabled in local development.
if (process.env.USE_PUBLIC_DNS === "true") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const authRoutes = require("./routes/auth");
const dashboardRoutes = require("./routes/dashboard");
const serviceRoutes = require("./routes/services");
const tokenRoutes = require("./routes/tokens");
const { migrateTokenNumbers } = require("./utils/tokenMigration");

const app = express();
const port = process.env.PORT || 5000;

// Allow local development and deployed frontend.
const allowedOrigins = [
  "http://localhost:5173",
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/tokens", tokenRoutes);

app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Request body must be valid JSON.",
    });
  }

  console.error(error);

  return res.status(500).json({
    message: "Something went wrong. Please try again.",
  });
});

async function startServer() {
  if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
    throw new Error(
      "MONGODB_URI and JWT_SECRET must be set in server/.env."
    );
  }

  await mongoose.connect(process.env.MONGODB_URI);

  await migrateTokenNumbers(mongoose.connection.db);

  app.listen(port, () => {
    console.log(`QueueLess server listening on port ${port}`);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`Could not start QueueLess server: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { app, startServer };
