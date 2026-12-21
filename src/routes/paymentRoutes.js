const express = require("express");
const router = express.Router();

const verifyToken = require("../middleware/verifyToken");
const authorizeRole = require("../middleware/authorizeRole");

const {
  createArtworkCheckout,
  createSubscriptionCheckout,
  getPurchaseHistory,
  getArtistSalesHistory,
} = require("../controllers/paymentController");

const {
  paymentSuccess,
  paymentFail,
  paymentCancel,
  paymentIPN,
} = require("../controllers/paymentCallbackController");

// Authenticated payment routes
router.post("/artwork/checkout", verifyToken, createArtworkCheckout);
router.post("/subscription/checkout", verifyToken, createSubscriptionCheckout);

// Authenticated purchase history
router.get("/history", verifyToken, getPurchaseHistory);

router.get(
  "/artist/sales",
  verifyToken,
  authorizeRole("artist"),
  getArtistSalesHistory
);

// Public SSLCommerz callbacks
router.post("/success", paymentSuccess);
router.post("/fail", paymentFail);
router.post("/cancel", paymentCancel);
router.post("/ipn", paymentIPN);

module.exports = router;