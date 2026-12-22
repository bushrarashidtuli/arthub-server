
const mongoose = require("mongoose");
const sslcommerz = require("../config/sslcommerz");

const Transaction = require("../models/Transaction");
const Purchase = require("../models/Purchase");
const Artwork = require("../models/Artwork");
const User = require("../models/User");

const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";

const limits = {
  Free: 3,
  Pro: 9,
  Premium: Infinity,
};

// Get the effective subscription based on its expiry date
const getActiveSubscription = (user) => {
  const isSubscriptionActive =
    ["Pro", "Premium"].includes(user.subscription) &&
    user.subscriptionExpiresAt &&
    new Date(user.subscriptionExpiresAt) > new Date();

  return isSubscriptionActive ? user.subscription : "Free";
};

// Verify the payment directly with SSLCommerz
const verifyPayment = async (payload) => {
  const { tran_id, val_id } = payload;

  if (!tran_id || !val_id) {
    throw new Error("Missing transaction or validation ID.");
  }

  const transaction = await Transaction.findOne({
    tranId: tran_id,
  });

  if (!transaction) {
    throw new Error("Transaction not found.");
  }

  // Avoid processing an already completed payment again
  if (transaction.status === "completed") {
    return { alreadyCompleted: true };
  }

  if (transaction.status !== "pending") {
    throw new Error("Transaction is not pending.");
  }

  const validation = await sslcommerz.validate({
    val_id,
  });

  if (!["VALID", "VALIDATED"].includes(validation.status)) {
    throw new Error("SSLCommerz payment validation failed.");
  }

  if (
    String(validation.tran_id) !== transaction.tranId ||
    String(validation.currency).toUpperCase() !== "BDT" ||
    Math.abs(Number(validation.amount) - transaction.amount) > 0.01
  ) {
    throw new Error("Payment information does not match.");
  }

  return { transaction, validation };
};

// Complete payment and update the database atomically
const completePayment = async (payload) => {
  const { transaction, validation, alreadyCompleted } =
    await verifyPayment(payload);

  if (alreadyCompleted) {
    return;
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      // Only one callback can claim a pending transaction
      const currentTransaction = await Transaction.findOne({
        _id: transaction._id,
        status: "pending",
      }).session(session);

      if (!currentTransaction) {
        const latest = await Transaction.findById(
          transaction._id
        ).session(session);

        if (latest?.status === "completed") {
          return;
        }

        throw new Error("Transaction is no longer pending.");
      }

      const user = await User.findById(
        currentTransaction.buyer
      ).session(session);

      if (!user) {
        throw new Error("Buyer account not found.");
      }

      if (currentTransaction.type === "purchase") {
        const artwork = await Artwork.findOne({
          _id: currentTransaction.artwork,
          isPublished: true,
        }).session(session);

        if (!artwork) {
          throw new Error("Artwork is unavailable.");
        }

        if (
          artwork.artist.toString() === user._id.toString()
        ) {
          throw new Error("Cannot purchase your own artwork.");
        }

        const existingPurchase = await Purchase.findOne({
          buyer: user._id,
          artwork: artwork._id,
        }).session(session);

        if (existingPurchase) {
          throw new Error("Artwork has already been purchased.");
        }

        const purchaseCount = await Purchase.countDocuments({
          buyer: user._id,
        }).session(session);

        const activeSubscription = getActiveSubscription(user);
        const purchaseLimit = limits[activeSubscription];

        if (purchaseCount >= purchaseLimit) {
          throw new Error("Purchase limit reached.");
        }

        // Mark artwork sold so it cannot be purchased again
        const artworkUpdate = await Artwork.updateOne(
          {
            _id: artwork._id,
            isPublished: true,
          },
          {
            $set: { isPublished: false },
            $inc: { salesCount: 1 },
          },
          { session }
        );

        if (artworkUpdate.modifiedCount !== 1) {
          throw new Error("Artwork is no longer available.");
        }

        await Purchase.create(
          [
            {
              buyer: user._id,
              artwork: artwork._id,
              transaction: currentTransaction._id,
              amount: currentTransaction.amount,
            },
          ],
          { session }
        );
      } else if (currentTransaction.type === "subscription") {
        if (
          !["Pro", "Premium"].includes(currentTransaction.plan)
        ) {
          throw new Error("Invalid subscription plan.");
        }

        const now = new Date();

        const currentExpiry = user.subscriptionExpiresAt
          ? new Date(user.subscriptionExpiresAt)
          : now;

        const hasActiveSubscription =
          ["Pro", "Premium"].includes(user.subscription) &&
          currentExpiry > now;

        // Extend an active subscription instead of losing remaining days
        const renewalStart = hasActiveSubscription
          ? currentExpiry
          : now;

        user.subscription = currentTransaction.plan;

        user.subscriptionExpiresAt = new Date(
          renewalStart.getTime() + 30 * 24 * 60 * 60 * 1000
        );

        await user.save({ session });
      } else {
        throw new Error("Unknown transaction type.");
      }

      currentTransaction.status = "completed";
      currentTransaction.bankTransactionId =
        validation.bank_tran_id || null;

      await currentTransaction.save({ session });
    });
  } finally {
    await session.endSession();
  }
};

// Successful browser callback
exports.paymentSuccess = async (req, res) => {
  try {
    await completePayment(req.body);

    return res.redirect(`${CLIENT_URL}/payment/success`);
  } catch (error) {
    console.error("Payment verification error:", error);

    return res.redirect(`${CLIENT_URL}/payment/failed`);
  }
};

// Failed payment callback
exports.paymentFail = async (req, res) => {
  try {
    const { tran_id } = req.body;

    if (tran_id) {
      await Transaction.findOneAndUpdate(
        {
          tranId: tran_id,
          status: "pending",
        },
        {
          $set: { status: "failed" },
        }
      );
    }

    return res.redirect(`${CLIENT_URL}/payment/failed`);
  } catch (error) {
    console.error("Payment failure callback error:", error);

    return res.redirect(`${CLIENT_URL}/payment/failed`);
  }
};

// Cancelled payment callback
exports.paymentCancel = async (req, res) => {
  try {
    const { tran_id } = req.body;

    if (tran_id) {
      await Transaction.findOneAndUpdate(
        {
          tranId: tran_id,
          status: "pending",
        },
        {
          $set: { status: "failed" },
        }
      );
    }

    return res.redirect(`${CLIENT_URL}/payment/cancelled`);
  } catch (error) {
    console.error("Payment cancellation error:", error);

    return res.redirect(`${CLIENT_URL}/payment/cancelled`);
  }
};

// Server-to-server IPN notification
exports.paymentIPN = async (req, res) => {
  try {
    await completePayment(req.body);

    return res.status(200).send("Payment notification processed.");
  } catch (error) {
    console.error("Payment IPN verification error:", error);

    return res.status(400).send(
      "Payment notification could not be verified."
    );
  }
};
