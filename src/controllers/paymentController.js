const sslcommerz = require("../config/sslcommerz");
const Artwork = require("../models/Artwork");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const Purchase = require("../models/Purchase");

const SERVER_URL = process.env.SERVER_URL || "http://localhost:5000";

const limits = {
  Free: 3,
  Pro: 9,
  Premium: Infinity,
};

const customerDetails = (user) => ({
  cus_name: user.name,
  cus_email: user.email,
  cus_add1: "Dhaka",
  cus_city: "Dhaka",
  cus_postcode: "1000",
  cus_country: "Bangladesh",
  cus_phone: user.phone || "01700000000",
});

const createPayment = async ({
  transaction,
  user,
  productName,
  productCategory,
  amount,
}) => {
  return sslcommerz.init({
    total_amount: amount,
    currency: "BDT",
    tran_id: transaction.tranId,

    success_url: `${SERVER_URL}/api/payments/success`,
    fail_url: `${SERVER_URL}/api/payments/fail`,
    cancel_url: `${SERVER_URL}/api/payments/cancel`,
    ipn_url: `${SERVER_URL}/api/payments/ipn`,

    shipping_method: "NO",
    product_name: productName,
    product_category: productCategory,
    product_profile: "general",

    ...customerDetails(user),
  });
};

// Create artwork purchase checkout
exports.createArtworkCheckout = async (req, res) => {
  let transaction;

  try {
    const { artworkId } = req.body;

    if (!artworkId) {
      return res.status(400).json({
        success: false,
        message: "Artwork ID is required.",
      });
    }

    const artwork = await Artwork.findOne({
      _id: artworkId,
      isPublished: true,
    });

    if (!artwork) {
      return res.status(404).json({
        success: false,
        message: "Artwork not found or unavailable.",
      });
    }

    if (artwork.artist.toString() === req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You cannot purchase your own artwork.",
      });
    }

    const existingPurchase = await Purchase.findOne({
      buyer: req.user._id,
      artwork: artwork._id,
    });

    if (existingPurchase) {
      return res.status(409).json({
        success: false,
        message: "You have already purchased this artwork.",
      });
    }

    const purchaseCount = await Purchase.countDocuments({
      buyer: req.user._id,
    });

    const isSubscriptionActive =
      ["Pro", "Premium"].includes(req.user.subscription) &&
      req.user.subscriptionExpiresAt &&
      new Date(req.user.subscriptionExpiresAt) > new Date();

    const activeSubscription = isSubscriptionActive
      ? req.user.subscription
      : "Free";

    const purchaseLimit = limits[activeSubscription] ?? 3;
    if (purchaseCount >= purchaseLimit) {
      return res.status(403).json({
        success: false,
        message:
          "You have reached your purchase limit. Upgrade your subscription.",
      });
    }

    transaction = await Transaction.create({
      buyer: req.user._id,
      artwork: artwork._id,
      amount: artwork.price,
      currency: "BDT",
      type: "purchase",
      status: "pending",
    });

    transaction.tranId = transaction._id.toString();
    await transaction.save();

    const payment = await createPayment({
      transaction,
      user: req.user,
      productName: artwork.title,
      productCategory: artwork.category,
      amount: artwork.price,
    });

    if (!payment?.GatewayPageURL) {
      throw new Error("SSLCommerz did not return a payment URL.");
    }

    return res.json({
      success: true,
      checkoutURL: payment.GatewayPageURL,
    });
  } catch (error) {
    console.error("Artwork payment error:", error);

    if (transaction) {
      transaction.status = "failed";
      await transaction.save().catch(console.error);
    }

    return res.status(500).json({
      success: false,
      message: "Unable to initialize artwork payment.",
    });
  }
};

// Create subscription checkout
exports.createSubscriptionCheckout = async (req, res) => {
  let transaction;

  try {
    const { plan } = req.body;

    const plans = {
      Pro: { price: 999, name: "ArtHub Pro" },
      Premium: { price: 1999, name: "ArtHub Premium" },
    };

    const selectedPlan = plans[plan];

    if (!selectedPlan) {
      return res.status(400).json({
        success: false,
        message: "Invalid subscription plan.",
      });
    }

    transaction = await Transaction.create({
      buyer: req.user._id,
      amount: selectedPlan.price,
      currency: "BDT",
      type: "subscription",
      status: "pending",
      plan,
    });

    transaction.tranId = transaction._id.toString();
    await transaction.save();

    const payment = await createPayment({
      transaction,
      user: req.user,
      productName: selectedPlan.name,
      productCategory: "Subscription",
      amount: selectedPlan.price,
    });

    if (!payment?.GatewayPageURL) {
      throw new Error("SSLCommerz did not return a payment URL.");
    }

    return res.json({
      success: true,
      checkoutURL: payment.GatewayPageURL,
    });
  } catch (error) {
    console.error("Subscription payment error:", error);

    if (transaction) {
      transaction.status = "failed";
      await transaction.save().catch(console.error);
    }

    return res.status(500).json({
      success: false,
      message: "Unable to initialize subscription payment.",
    });
  }
};

// Get current user's purchase history
exports.getPurchaseHistory = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const [purchases, totalPurchases] = await Promise.all([
      Purchase.find({ buyer: req.user._id })
        .populate("artwork", "title imageURL category price artist")
        .populate("transaction", "amount currency status createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Purchase.countDocuments({ buyer: req.user._id }),
    ]);

    return res.status(200).json({
      success: true,
      purchases,
      pagination: {
        totalPurchases,
        currentPage: page,
        totalPages: Math.ceil(totalPurchases / limit),
        limit,
      },
    });
  } catch (error) {
    console.error("Purchase history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve purchase history.",
    });
  }
};

// Get sales history for the logged-in artist
exports.getArtistSalesHistory = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    // Find artworks owned by this artist
    const artworks = await Artwork.find({
      artist: req.user._id,
    }).select("_id");

    const artworkIds = artworks.map((artwork) => artwork._id);

    // Find purchases of the artist's artworks
    const [sales, totalSales, revenueResult] = await Promise.all([
      Purchase.find({ artwork: { $in: artworkIds } })
        .populate("buyer", "name email photoURL")
        .populate("artwork", "title imageURL category price")
        .populate("transaction", "amount currency status createdAt")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Purchase.countDocuments({
        artwork: { $in: artworkIds },
      }),

      Purchase.aggregate([
        {
          $match: {
            artwork: { $in: artworkIds },
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$amount" },
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      sales,
      summary: {
        totalSales,
        totalRevenue: revenueResult[0]?.totalRevenue || 0,
      },
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalSales / limit),
        limit,
      },
    });
  } catch (error) {
    console.error("Artist sales history error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve artist sales history.",
    });
  }
};
