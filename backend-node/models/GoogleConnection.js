const mongoose = require("mongoose");

const googleConnectionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },

    refreshTokenEncrypted: {
      type: String,
      required: true,
      select: false
    },

    refreshTokenIv: {
      type: String,
      required: true,
      select: false
    },

    refreshTokenAuthTag: {
      type: String,
      required: true,
      select: false
    },

    scope: {
      type: String,
      default: ""
    },

    connectedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model(
  "GoogleConnection",
  googleConnectionSchema
);