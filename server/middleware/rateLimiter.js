const { countToday } = require('../utils/publicUser');

// Stop users who have reached their daily request limit.
const checkRateLimit = async (req, res, next) => {
  try {
    const used = await countToday(req.user._id);
    if (used >= req.user.requestLimit) {
      return res.status(429).json({
        error: `You have used all ${req.user.requestLimit} requests for today. Your limit resets at midnight UTC.`,
        limit: req.user.requestLimit,
        used,
      });
    }
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = checkRateLimit;
