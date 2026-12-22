
const Artwork = require("../models/Artwork");
const User = require("../models/User");
const Purchase = require("../models/Purchase");

const allowedCategories = [
  "Painting",
  "Photography",
  "Digital Art",
  "Sculpture",
  "Illustration",
  "Abstract",
];


// Get all registered artists, including artists without artworks
exports.getAllArtists = async (req, res) => {
  try {
    const [artists, artworkStats] = await Promise.all([
      User.find({ role: "artist" })
        .select("name photoURL")
        .sort({ createdAt: -1 })
        .lean(),

      Artwork.aggregate([
        {
          $group: {
            _id: "$artist",
            artworkCount: { $sum: 1 },
            salesCount: {
              $sum: { $ifNull: ["$salesCount", 0] },
            },
          },
        },
      ]),
    ]);

    const statsMap = new Map(
      artworkStats.map((item) => [
        item._id.toString(),
        {
          artworkCount: item.artworkCount,
          salesCount: item.salesCount,
        },
      ])
    );

    const artistsWithStats = artists.map((artist) => {
      const stats = statsMap.get(artist._id.toString());

      return {
        _id: artist._id,
        name: artist.name,
        photoURL: artist.photoURL || "",
        artworkCount: stats?.artworkCount || 0,
        salesCount: stats?.salesCount || 0,
      };
    });

    return res.json({
      success: true,
      count: artistsWithStats.length,
      artists: artistsWithStats,
    });
  } catch (error) {
    console.error("Get artists error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve artists.",
    });
  }
};

// Get all published artworks
exports.getArtworks = async (req, res) => {
  try {
    const {
      search = "",
      category,
      minPrice,
      maxPrice,
      sort = "newest",
      page = 1,
      limit = 9,
    } = req.query;

    if (search.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Search text is too long.",
      });
    }

    const pageNumber = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(12, Math.max(1, Number(limit) || 9));

    const filter = { isPublished: true };

    if (search.trim()) {
      const regex = new RegExp(
        search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      const matchingArtists = await User.find({
        name: regex,
        role: "artist",
      }).select("_id");

      filter.$or = [
        { title: regex },
        { artist: { $in: matchingArtists.map((artist) => artist._id) } },
      ];
    }

    if (category) {
      if (!allowedCategories.includes(category)) {
        return res.status(400).json({
          success: false,
          message: "Invalid artwork category.",
        });
      }

      filter.category = category;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      const priceFilter = {};

      if (minPrice !== undefined) {
        priceFilter.$gte = Number(minPrice);
      }

      if (maxPrice !== undefined) {
        priceFilter.$lte = Number(maxPrice);
      }

      if (
        Object.values(priceFilter).some((value) => !Number.isFinite(value)) ||
        (priceFilter.$gte !== undefined && priceFilter.$gte < 0) ||
        (priceFilter.$lte !== undefined && priceFilter.$lte < 0) ||
        (priceFilter.$gte !== undefined &&
          priceFilter.$lte !== undefined &&
          priceFilter.$gte > priceFilter.$lte)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid price range.",
        });
      }

      filter.price = priceFilter;
    }

    const sortOptions = {
      newest: { createdAt: -1 },
      "price-asc": { price: 1 },
      "price-desc": { price: -1 },
    };

    if (!sortOptions[sort]) {
      return res.status(400).json({
        success: false,
        message: "Invalid sorting option.",
      });
    }

    const [artworks, total] = await Promise.all([
      Artwork.find(filter)
        .populate("artist", "name photoURL")
        .sort(sortOptions[sort])
        .skip((pageNumber - 1) * pageSize)
        .limit(pageSize),

      Artwork.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      artworks,
      pagination: {
        total,
        page: pageNumber,
        limit: pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    console.error("Get artworks error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve artworks.",
    });
  }
};

// Get one artwork
exports.getArtworkById = async (req, res) => {
  try {
    const artwork = await Artwork.findOne({
      _id: req.params.id,
      isPublished: true,
    }).populate("artist", "name photoURL");

    if (!artwork) {
      return res.status(404).json({
        success: false,
        message: "Artwork not found.",
      });
    }

    return res.json({
      success: true,
      artwork,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: "Invalid artwork ID.",
    });
  }
};

// Create artwork (artist only)
exports.createArtwork = async (req, res) => {
  try {
    const { title, description, imageURL, price, category } = req.body;

    if (
      !title?.trim() ||
      !description?.trim() ||
      !imageURL?.trim() ||
      price === undefined ||
      !category
    ) {
      return res.status(400).json({
        success: false,
        message: "All artwork fields are required.",
      });
    }

    const parsedPrice = Number(price);

    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return res.status(400).json({
        success: false,
        message: "Price must be greater than zero.",
      });
    }

    if (!allowedCategories.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid artwork category.",
      });
    }

    if (!/^https?:\/\/\S+$/i.test(imageURL)) {
      return res.status(400).json({
        success: false,
        message: "A valid artwork image URL is required.",
      });
    }

    const artwork = await Artwork.create({
      title: title.trim(),
      description: description.trim(),
      imageURL: imageURL.trim(),
      price: parsedPrice,
      category,
      artist: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Artwork published successfully.",
      artwork,
    });
  } catch (error) {
    console.error("Create artwork error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to publish artwork.",
    });
  }
};

// Update own artwork
exports.updateArtwork = async (req, res) => {
  try {
    const artwork = await Artwork.findById(req.params.id);

    if (!artwork) {
      return res.status(404).json({
        success: false,
        message: "Artwork not found.",
      });
    }

    if (artwork.artist.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own artwork.",
      });
    }

    const { title, description, imageURL, price, category } = req.body;

    if (title !== undefined) {
      if (typeof title !== "string" || !title.trim()) {
        return res.status(400).json({
          success: false,
          message: "Invalid title.",
        });
      }
      artwork.title = title.trim();
    }

    if (description !== undefined) {
      if (typeof description !== "string" || !description.trim()) {
        return res.status(400).json({
          success: false,
          message: "Invalid description.",
        });
      }
      artwork.description = description.trim();
    }

    if (imageURL !== undefined) {
      if (
        typeof imageURL !== "string" ||
        !/^https?:\/\/\S+$/i.test(imageURL)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid image URL.",
        });
      }
      artwork.imageURL = imageURL.trim();
    }

    if (price !== undefined) {
      const parsedPrice = Number(price);

      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid price.",
        });
      }

      artwork.price = parsedPrice;
    }

    if (category !== undefined) {
      if (!allowedCategories.includes(category)) {
        return res.status(400).json({
          success: false,
          message: "Invalid category.",
        });
      }

      artwork.category = category;
    }

    await artwork.save();

    return res.json({
      success: true,
      message: "Artwork updated successfully.",
      artwork,
    });
  } catch (error) {
    console.error("Update artwork error:", error);

    return res.status(400).json({
      success: false,
      message: "Unable to update artwork.",
    });
  }
};

// Delete own artwork
exports.deleteArtwork = async (req, res) => {
  try {
    const artwork = await Artwork.findById(req.params.id);

    if (!artwork) {
      return res.status(404).json({
        success: false,
        message: "Artwork not found.",
      });
    }

    if (artwork.artist.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own artwork.",
      });
    }

    const existingPurchase = await Purchase.exists({
      artwork: artwork._id,
    });

    if (existingPurchase) {
      return res.status(409).json({
        success: false,
        message:
          "This artwork has been purchased and cannot be deleted because it is part of a buyer's purchase history.",
      });
    }

    await artwork.deleteOne();

    return res.json({
      success: true,
      message: "Artwork deleted successfully.",
    });
  } catch (error) {
    console.error("Delete artwork error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete artwork.",
    });
  }
};

// Get artist's own artworks
exports.getMyArtworks = async (req, res) => {
  try {
    const artworks = await Artwork.find({
      artist: req.user._id,
    }).sort({ createdAt: -1 });

    return res.json({
      success: true,
      artworks,
    });
  } catch (error) {
    console.error("Get my artworks error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your artworks.",
    });
  }
};
