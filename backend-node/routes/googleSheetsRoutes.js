const express = require("express");

const {
  startGoogleAuthorization,
  handleGoogleCallback,
  getGoogleConnectionStatus,
  createGoogleSpreadsheet
} = require("../controllers/googleSheetsController");

const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// Start Google account authorization.
router.post("/connect", protect, startGoogleAuthorization);

// Google redirects the browser here after authorization.
// This route intentionally does not use protect because
// Google's redirect does not contain the Home Gig JWT.
router.get("/callback", handleGoogleCallback);

// Check whether the logged-in user has connected Google.
router.get("/status", protect, getGoogleConnectionStatus);

// Create and populate a Google Sheets spreadsheet.
router.post("/export", protect, createGoogleSpreadsheet);

module.exports = router;