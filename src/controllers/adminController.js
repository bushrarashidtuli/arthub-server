
const User = require("../models/User");
const Artwork = require("../models/Artwork");
const Transaction = require("../models/Transaction");
const Comment = require("../models/Comment");

exports.getDashboardStats = async (req, res) => {
  try {
    const [
      totalUsers,
      totalArtists,
      totalArtworks,
      publishedArtworks,
      totalTransactions,
      completedTransactions,
      revenueResult,
      recentTransactions,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "artist" }),
      Artwork.countDocuments(),
      Artwork.countDocuments({ isPublished: true }),
      Transaction.countDocuments(),
      Transaction.countDocuments({ status: "completed" }),
      Transaction.aggregate([
        { $match: { status: "completed" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      Transaction.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .populate("buyer", "name email")
        .populate("artwork", "title imageURL"),
    ]);

    const totalRevenue = revenueResult[0]?.total || 0;

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalArtists,
        totalArtworks,
        publishedArtworks,
        totalTransactions,
        completedTransactions,
        totalRevenue,
      },
      recentTransactions,
    });
  } catch (error) {
    console.error("Admin dashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve admin dashboard statistics.",
    });
  }
};


exports.getAllUsers = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const { search, role } = req.query;

    const filter = {};

    if (role) {
      if (!["user", "artist", "admin"].includes(role)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user role filter.",
        });
      }

      filter.role = role;
    }

    if (search) {
      if (search.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Search query cannot exceed 100 characters.",
        });
      }

      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { name: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } },
      ];
    }

    const [users, totalUsers] = await Promise.all([
      User.find(filter)
        .select("-password")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      users,
      pagination: {
        totalUsers,
        currentPage: page,
        totalPages: Math.ceil(totalUsers / limit),
        limit,
      },
    });
  } catch (error) {
    console.error("Admin user management error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve users.",
    });
  }
};


const mongoose = require("mongoose");

exports.updateUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    if (!["user", "artist", "admin"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Choose user, artist, or admin.",
      });
    }

    if (userId === req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own role.",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    user.role = role;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "User role updated successfully.",
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Admin role update error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update user role.",
    });
  }
};


exports.getAllTransactions = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const { status, type } = req.query;
    const filter = {};

    if (status) {
      if (!["pending", "completed", "failed"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid transaction status.",
        });
      }

      filter.status = status;
    }

    if (type) {
      if (!["purchase", "subscription"].includes(type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid transaction type.",
        });
      }

      filter.type = type;
    }

    const [transactions, totalTransactions] = await Promise.all([
      Transaction.find(filter)
        .populate("buyer", "name email")
        .populate("artwork", "title imageURL")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Transaction.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      transactions,
      pagination: {
        totalTransactions,
        currentPage: page,
        totalPages: Math.ceil(totalTransactions / limit),
        limit,
      },
    });
  } catch (error) {
    console.error("Admin transaction management error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve transactions.",
    });
  }
};

exports.deleteArtworkByAdmin = async (req, res) => {
  try {
    const { artworkId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(artworkId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid artwork ID.",
      });
    }

    const artwork = await Artwork.findById(artworkId);

    if (!artwork) {
      return res.status(404).json({
        success: false,
        message: "Artwork not found.",
      });
    }

    await Comment.deleteMany({ artwork: artworkId });
    await Artwork.findByIdAndDelete(artworkId);

    return res.status(200).json({
      success: true,
      message: "Artwork deleted successfully by admin.",
    });
  } catch (error) {
    console.error("Admin artwork deletion error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete artwork.",
    });
  }
};