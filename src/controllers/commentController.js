const Comment = require("../models/Comment");
const Purchase = require("../models/Purchase");
const Artwork = require("../models/Artwork");

// Get comments for an artwork
exports.getComments = async (req, res) => {
  try {
    const artwork = await Artwork.findById(req.params.artworkId);

    if (!artwork || !artwork.isPublished) {
      return res.status(404).json({
        success: false,
        message: "Artwork not found.",
      });
    }

    const comments = await Comment.find({
      artwork: req.params.artworkId,
    })
      .populate("user", "name photoURL")
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      comments,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: "Invalid artwork ID.",
    });
  }
};

// Add a comment — verified buyers only
exports.addComment = async (req, res) => {
  try {
    const { text } = req.body;
    const { artworkId } = req.params;

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({
        success: false,
        message: "Comment cannot be empty.",
      });
    }

    if (text.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Comment cannot exceed 1000 characters.",
      });
    }

    const artwork = await Artwork.findOne({
      _id: artworkId,
      isPublished: true,
    });

    if (!artwork) {
      return res.status(404).json({
        success: false,
        message: "Artwork not found.",
      });
    }

    const purchase = await Purchase.findOne({
      buyer: req.user._id,
      artwork: artworkId,
    });

    if (!purchase) {
      return res.status(403).json({
        success: false,
        message: "Only verified buyers can comment on this artwork.",
      });
    }

    const comment = await Comment.create({
      artwork: artworkId,
      user: req.user._id,
      text: text.trim(),
    });

    await comment.populate("user", "name photoURL");

    return res.status(201).json({
      success: true,
      message: "Comment added successfully.",
      comment,
    });
  } catch (error) {
    console.error("Add comment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to add comment.",
    });
  }
};

// Edit own comment
exports.updateComment = async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({
        success: false,
        message: "Comment cannot be empty.",
      });
    }

    if (text.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Comment cannot exceed 1000 characters.",
      });
    }

    const comment = await Comment.findById(req.params.commentId);

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found.",
      });
    }

    if (comment.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own comments.",
      });
    }

    comment.text = text.trim();
    await comment.save();
    await comment.populate("user", "name photoURL");

    return res.json({
      success: true,
      message: "Comment updated successfully.",
      comment,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to update comment.",
    });
  }
};

// Delete own comment
exports.deleteComment = async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.commentId);

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: "Comment not found.",
      });
    }

    if (comment.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own comments.",
      });
    }

    await comment.deleteOne();

    return res.json({
      success: true,
      message: "Comment deleted successfully.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to delete comment.",
    });
  }
};