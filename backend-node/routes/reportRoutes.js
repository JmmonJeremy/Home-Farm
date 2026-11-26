const express = require("express");
const { generateOrdersPaymentsCsv, getReportDefaultDates } = require("../controllers/reportController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/default-dates", protect, getReportDefaultDates);
router.get("/orders-payments.csv", protect, generateOrdersPaymentsCsv);

module.exports = router;
