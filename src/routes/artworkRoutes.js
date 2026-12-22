
const express = require("express");
const router = express.Router();

const {
  getAllArtists,
  getArtworks,
  getArtworkById,
  createArtwork,
  updateArtwork,
  deleteArtwork,
  getMyArtworks,
} = require("../controllers/artworkController");

const verifyToken = require("../middleware/verifyToken");
const authorizeRole = require("../middleware/authorizeRole");

// Public routes
router.get("/artists", getAllArtists);
router.get("/", getArtworks);

// Protected artist route
router.get(
  "/my-artworks",
  verifyToken,
  authorizeRole("artist"),
  getMyArtworks
);

// Artwork details
router.get("/:id", getArtworkById);

// Artist management
router.post("/", verifyToken, authorizeRole("artist"), createArtwork);
router.patch("/:id", verifyToken, authorizeRole("artist"), updateArtwork);
router.delete("/:id", verifyToken, authorizeRole("artist"), deleteArtwork);

module.exports = router;
