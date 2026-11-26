const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true
    },
    productName: {
      type: String,
      required: true,
      trim: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0
    }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    orderNumber: {
      type: String,
      required: true,
      trim: true
    },

    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null
    },

    orderSource: {
      type: String,
      trim: true,
      default: "Order"
    },

    orderDate: {
      type: Date,
      default: Date.now
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: function (items) {
          return items.length > 0;
        },
        message: "An order must contain at least one item."
      }
    },

    orderTotal: {
      type: Number,
      required: true,
      min: 0
    },

    paymentStatus: {
      type: String,
      enum: ["Unpaid", "Paid"],
      default: "Unpaid"
    },

    paymentDate: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

orderSchema.index({ ownerId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index({ ownerId: 1, orderSource: 1, orderDate: -1});

module.exports = mongoose.model("Order", orderSchema);
