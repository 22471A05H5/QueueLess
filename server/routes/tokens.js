const express = require("express");
const { requireAuth } = require("../middleware/auth");
const {
  createCustomerToken,
  getCurrentCustomerTokens,
  getCustomerTokenHistory,
  cancelCustomerToken,
} = require("../controllers/tokens");

const router = express.Router();

router.use(requireAuth);
router.post("/", createCustomerToken);
router.get("/my/current", getCurrentCustomerTokens);
router.get("/my/history", getCustomerTokenHistory);
router.patch("/:id/cancel", cancelCustomerToken);

module.exports = router;
