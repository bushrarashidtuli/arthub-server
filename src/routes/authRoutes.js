const express = require("express");
const router = express.Router();

const {
  register,
  login,
  logout,
  getMe,
  updateProfile,
} = require("../controllers/authController");

const verifyToken = require("../middleware/verifyToken");

// Public routes
router.post("/register", register);
router.post("/login", login);
router.post("/logout", logout);

// Protected routes
router.get("/me", verifyToken, getMe);
router.patch("/profile", verifyToken, updateProfile);

module.exports = router;