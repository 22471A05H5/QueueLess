const express = require("express");
const { requireAuth, requireAdmin } = require("../middleware/auth");
const {
  listActiveServices,
  listServices,
  createService,
  updateService,
  toggleServiceStatus,
} = require("../controllers/services");

const router = express.Router();
router.get("/active", requireAuth, listActiveServices);
router.get("/", requireAuth, requireAdmin, listServices);
router.post("/", requireAuth, requireAdmin, createService);
router.put("/:id", requireAuth, requireAdmin, updateService);
router.patch("/:id/status", requireAuth, requireAdmin, toggleServiceStatus);

module.exports = router;
