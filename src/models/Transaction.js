
const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    artwork: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Artwork",
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "BDT",
      uppercase: true,
    },
    type: {
      type: String,
      enum: ["purchase", "subscription"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "completed", "failed"],
      default: "pending",
    },
    paymentMethod: {
      type: String,
      default: "SSLCommerz",
    },
    tranId: {
      type: String,
      unique: true,
      sparse: true,
    },
    bankTransactionId: {
      type: String,
      default: null,
    },
    plan: {
      type: String,
      enum: ["Pro", "Premium"],
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Transaction", transactionSchema);
