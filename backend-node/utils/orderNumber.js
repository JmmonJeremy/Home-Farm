
const Order = require("../models/Order");

const getNextOrderNumber = async (ownerId) => {
  const [result] = await Order.aggregate([
    { $match: { ownerId } },
    {
      $group: {
        _id: null,
        maxOrderNumber: {
          $max: {
            $convert: {
              input: "$orderNumber",
              to: "int",
              onError: 0,
              onNull: 0
            }
          }
        }
      }
    }
  ]);

  return String(
    Math.max(result?.maxOrderNumber || 1000, 1000) + 1
  );
};

module.exports = { getNextOrderNumber };
