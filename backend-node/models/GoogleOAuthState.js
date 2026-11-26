const mongoose = require("mongoose");

const googleOAuthStateSchema = new mongoose.Schema(
  {
    stateHash: {
      type: String,
      required: true,
      unique: true
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    frontendOrigin: {
      type: String,
      required: true
    },

    expiresAt: {
      type: Date,
      required: true,
      index: {
        expires: 0
      }
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model(
  "GoogleOAuthState",
  googleOAuthStateSchema
);