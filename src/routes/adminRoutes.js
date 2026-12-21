const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/verifyToken");
const authorizeRole = require("../middleware/authorizeRole");

const {
  getDashboardStats,
  getAllUsers,
  updateUserRole,
  getAllTransactions,
  deleteArtworkByAdmin,
} = require("../controllers/adminController");

// All admin routes require authentication and admin role.
router.use(verifyToken, authorizeRole("admin"));

router.get("/dashboard", getDashboardStats);

router.get("/users", getAllUsers);

router.patch("/users/:userId/role", updateUserRole);

router.get("/transactions", getAllTransactions);

router.delete("/artworks/:artworkId", deleteArtworkByAdmin);

module.exports = router;