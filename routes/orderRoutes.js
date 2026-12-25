const express = require("express");
const router = express.Router();
const {
  createOrder,
  getMyOrders,
  getAllOrders,
  updateOrderStatus,
} = require("../controllers/orderController");
const {
  authenticateToken,
  optionalAuth,
  requireAdmin,
} = require("../middleware/auth");

router.post("/", optionalAuth, createOrder);
router.get("/my", authenticateToken, getMyOrders);
router.get("/", authenticateToken, requireAdmin, getAllOrders);
router.put("/:id/status", authenticateToken, requireAdmin, updateOrderStatus);

module.exports = router;
