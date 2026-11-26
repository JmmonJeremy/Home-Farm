const express = require("express");
const { createQuickSale, getQuickSaleHistory, getQuickSaleYearlyTotals } = require("../controllers/quickSaleController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", protect, createQuickSale);
router.get("/history", protect, getQuickSaleHistory);
router.get("/yearly-totals", protect, getQuickSaleYearlyTotals);

module.exports = router;
