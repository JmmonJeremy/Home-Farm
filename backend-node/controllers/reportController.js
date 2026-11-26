const Order = require("../models/Order");
const { buildReportExport, REPORT_TYPES } = require("../utils/reportExport");

const escapeCsvValue = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  let stringValue = String(value);

  // Prevent spreadsheet programs from interpreting
  // exported text as a formula.
  if (/^[=+\-@\t\r]/.test(stringValue)) {
    stringValue = "'" + stringValue;
  }

  if (
    stringValue.includes(",") ||
    stringValue.includes('"') ||
    stringValue.includes("\n") ||
    stringValue.includes("\r")
  ) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
};

const buildExportFileName = (reportType, startDate, endDate) => {
  let prefix = "Orders_Payments";

  if (reportType === REPORT_TYPES.QUICK_SALES) {
    prefix = "Quick_Sales";
  } else if (reportType === REPORT_TYPES.COMBINED) {
    prefix = "Orders_Payments_Quick_Sales";
  }

  if (startDate && endDate) {
    return `${prefix}_${startDate}_to_${endDate}.csv`;
  }

  if (startDate) {
    return `${prefix}_from_${startDate}.csv`;
  }

  if (endDate) {
    return `${prefix}_through_${endDate}.csv`;
  }

  return `${prefix}_All.csv`;
};

const generateOrdersPaymentsCsv = async (req, res) => {
  try {
    const { reportType, startDate, endDate } = req.query;

    const report = await buildReportExport({
      ownerId: req.user._id,
      reportType,
      startDate,
      endDate
    });

    const csvContent = report.rows
      .map(row => row.map(escapeCsvValue).join(","))
      .join("\n");

    const fileName = buildExportFileName(
      report.reportType,
      startDate,
      endDate
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${fileName}"`
    );

    res.status(200).send(csvContent);

  } catch (error) {
    if (
      error.message === "Invalid report type." ||
      error.message === "Invalid start or end date." ||
      error.message === "Start date must be on or before end date."
    ) {
      return res.status(400).json({
        message: error.message
      });
    }

    console.error("CSV export failed:", error.message);

    res.status(500).json({
      message: "Failed to generate CSV export."
    });
  }
};

// Retrieve the default dates for the selected report type.
const getReportDefaultDates = async (req, res) => {
  try {
    const reportType =
      req.query.reportType || REPORT_TYPES.COMBINED;

    if (!Object.values(REPORT_TYPES).includes(reportType)) {
      return res.status(400).json({
        message: "Invalid report type."
      });
    }

    const query = {
      ownerId: req.user._id
    };

    // Filter by the selected report type.
    if (reportType === REPORT_TYPES.ORDERS) {
      query.orderSource = { $ne: "Quick Sale" };
    } else if (reportType === REPORT_TYPES.QUICK_SALES) {
      query.orderSource = "Quick Sale";
    }

    // Find the earliest purchase/order date.
    const firstEntry = await Order.findOne({
      ...query,
      orderDate: { $type: "date" }
    })
      .sort({ orderDate: 1 })
      .select("orderDate")
      .lean();

    // Use the application's current date if there are no entries.
    const today = new Date();
    const todayDate = today.toISOString().slice(0, 10);

    res.json({
      reportType,
      startDate: firstEntry
        ? firstEntry.orderDate.toISOString().slice(0, 10)
        : todayDate,
      endDate: todayDate,
      hasEntries: Boolean(firstEntry)
    });

  } catch (error) {
    console.error(
      "Failed to retrieve report default dates:",
      error.message
    );

    res.status(500).json({
      message: "Failed to retrieve report default dates."
    });
  }
};

module.exports = {
  generateOrdersPaymentsCsv,
  getReportDefaultDates
};
