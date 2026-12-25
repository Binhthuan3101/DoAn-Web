const express = require("express");
const router = express.Router();
const {
  register,
  login,
  getMe,
  updateMe,
} = require("../controllers/authController");
const { authenticateToken } = require("../middleware/auth");

router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticateToken, getMe);
router.put("/me", authenticateToken, updateMe);

module.exports = router;
