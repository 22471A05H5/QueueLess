const express = require("express");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();

router.get("/customer", requireAuth, (req, res) => {
  if (req.user.role !== "customer") {
    return res.status(403).json({ message: "Customer access is required." });
  }

  return res.json({ message: `Welcome, ${req.user.name}.` });
});

router.get("/admin", requireAuth, requireAdmin, (req, res) => {
  res.json({ message: `Welcome, ${req.user.name}.` });
});

module.exports = router;
