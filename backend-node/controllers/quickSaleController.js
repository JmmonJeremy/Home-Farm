
const mongoose = require("mongoose");

const Order = require("../models/Order");
const Product = require("../models/Product");

const { getNextOrderNumber } = require("../utils/orderNumber");

// Validate and convert a date-only value without changing
// the selected calendar date because of timezone differences.
const parsePurchasedDate = (value) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date;
};

// --------------------------------------------------
// CREATE QUICK SALE
// POST /api/quick-sales
// --------------------------------------------------

const createQuickSale = async (req, res) => {
  try {
    const {
      datePurchased,
      productId,
      quantity,
      unitPrice
    } = req.body;

    // Validate the purchased date.
    const purchasedDate = parsePurchasedDate(datePurchased);

    if (!purchasedDate) {
      return res.status(400).json({
        message: "Please provide a valid date purchased."
      });
    }

    // Validate the product ID.
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({
        message: "Please select a valid product."
      });
    }

    // Validate the quantity.
    const parsedQuantity = Number(quantity);

    if (
      !Number.isInteger(parsedQuantity) ||
      parsedQuantity < 1
    ) {
      return res.status(400).json({
        message: "Quantity must be a positive whole number."
      });
    }

    // Validate the amount received per item.
    if (
      unitPrice === undefined ||
      unitPrice === null ||
      unitPrice === ""
    ) {
      return res.status(400).json({
        message: "Please enter the amount received per item."
      });
    }

    const parsedUnitPrice = Number(unitPrice);

    if (
      !Number.isFinite(parsedUnitPrice) ||
      parsedUnitPrice < 0
    ) {
      return res.status(400).json({
        message: "Amount received must be zero or greater."
      });
    }

    // Limit monetary calculations to two decimal places.
    const normalizedUnitPrice =
      Math.round((parsedUnitPrice + Number.EPSILON) * 100) / 100;

    const lineTotal =
      Math.round(
        (parsedQuantity * normalizedUnitPrice + Number.EPSILON) * 100
      ) / 100;

    // Verify that the product belongs to this owner
    // and is currently active.
    const product = await Product.findOne({
      _id: productId,
      ownerId: req.user._id,
      isActive: true
    });

    if (!product) {
      return res.status(404).json({
        message: "Product not found."
      });
    }

    // Generate the next shared order number.
    const orderNumber = await getNextOrderNumber(req.user._id);

    // Create the Quick Sale as an Order.
    const quickSale = await Order.create({
      ownerId: req.user._id,
      orderNumber,
      customerId: null,
      orderSource: "Quick Sale",
      orderDate: purchasedDate,

      items: [
        {
          productId: product._id,
          productName: product.name,
          quantity: parsedQuantity,
          unitPrice: normalizedUnitPrice,
          lineTotal
        }
      ],

      orderTotal: lineTotal,
      paymentStatus: "Paid",
      paymentDate: purchasedDate
    });

    // Inventory is intentionally NOT adjusted.
    // Automated inventory adjustments remain a stretch requirement.

    res.status(201).json({
      message: "Quick Sale recorded successfully.",
      quickSale
    });

  } catch (error) {
    console.error(
      "Quick Sale creation failed:",
      error.message
    );

    res.status(500).json({
      message: "Failed to record Quick Sale."
    });
  }
};


const getQuickSaleHistory = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const start = parsePurchasedDate(startDate);
    const end = parsePurchasedDate(endDate);

    if (!start || !end || start > end) {
      return res.status(400).json({
        message: "Please provide a valid start and end date."
      });
    }

    // Include the entire end date.
    const endExclusive = new Date(
      end.getTime() + 24 * 60 * 60 * 1000
    );

    const sales = await Order.aggregate([
      {
        $match: {
          ownerId: req.user._id,
          orderSource: "Quick Sale",
          orderDate: {
            $gte: start,
            $lt: endExclusive
          }
        }
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: {
            date: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$orderDate",
                timezone: "UTC"
              }
            },
            productId: "$items.productId"
          },
          productName: { $first: "$items.productName" },
          quantitySold: { $sum: "$items.quantity" },
          moneyReceived: { $sum: "$items.lineTotal" },
          transactionCount: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          date: "$_id.date",
          productId: "$_id.productId",
          productName: 1,
          quantitySold: 1,
          moneyReceived: { $round: ["$moneyReceived", 2] },
          transactionCount: 1
        }
      },
      {
        $sort: {
          date: -1,
          productName: 1
        }
      }
    ]);

    const totalReceived = Math.round(
      sales.reduce(
        (total, sale) => total + sale.moneyReceived,
        0
      ) * 100
    ) / 100;

    const totalQuantitySold = sales.reduce(
      (total, sale) => total + sale.quantitySold,
      0
    );

    res.json({
      startDate,
      endDate,
      sales,
      totalReceived,
      totalQuantitySold
    });

  } catch (error) {
    console.error(
      "Failed to retrieve Quick Sale history:",
      error.message
    );

    res.status(500).json({
      message: "Failed to retrieve Quick Sale history."
    });
  }
};


const getQuickSaleYearlyTotals = async (req, res) => {
  try {
    const yearlyTotals = await Order.aggregate([
      {
        $match: {
          ownerId: req.user._id,
          orderSource: "Quick Sale"
        }
      },
      {
        $group: {
          _id: {
            $year: {
              date: "$orderDate",
              timezone: "UTC"
            }
          },
          totalReceived: { $sum: "$orderTotal" },
          transactionCount: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          year: "$_id",
          totalReceived: { $round: ["$totalReceived", 2] },
          transactionCount: 1
        }
      },
      {
        $sort: { year: -1 }
      }
    ]);

    res.json({
      yearlyTotals,
      latestYear: yearlyTotals.length > 0
        ? yearlyTotals[0].year
        : null
    });

  } catch (error) {
    console.error(
      "Failed to retrieve Quick Sale yearly totals:",
      error.message
    );

    res.status(500).json({
      message: "Failed to retrieve Quick Sale yearly totals."
    });
  }
};


module.exports = {
  createQuickSale,
  getQuickSaleHistory,
  getQuickSaleYearlyTotals
};
