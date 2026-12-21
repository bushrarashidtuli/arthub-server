const express = require("express");
const router = express.Router();

const {
  getComments,
  addComment,
  updateComment,
  deleteComment,
} = require("../controllers/commentController");

const verifyToken = require("../middleware/verifyToken");

// Public: view comments
router.get("/:artworkId", getComments);

// Protected: add a comment
router.post("/:artworkId", verifyToken, addComment);

// Protected: edit or delete own comment
router.patch("/:commentId", verifyToken, updateComment);
router.delete("/:commentId", verifyToken, deleteComment);

module.exports = router;