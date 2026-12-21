const express = require('express');
const PromptRequest = require('../models/PromptRequest');
const { countToday, startOfToday } = require('../utils/publicUser');
const router = express.Router();

// @route   GET /api/stats/usage
// @desc    Get user's usage statistics
// @access  Private
router.get('/usage', async (req, res) => {
  try {
    const user = req.user;
    
    // Get daily usage for the last 7 days
    const dailyUsage = await getDailyUsage(user._id, 7);
    
    // Get total requests
    const totalRequests = await PromptRequest.countDocuments({ user: user._id });
    
    const requestsToday = await countToday(user._id);
    
    res.json({
      dailyUsage,
      totalRequests,
      requestsToday,
      requestLimit: user.requestLimit,
    });
  } catch (error) {
    console.error('Get usage stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Helper function to get daily usage
async function getDailyUsage(userId, days) {
  // Calculate start date (X days ago from today)
  const startDate = startOfToday();
  startDate.setUTCDate(startDate.getUTCDate() - (days - 1));
  
  // Get requests aggregated by day
  const dailyRequests = await PromptRequest.aggregate([
    {
      $match: {
        user: userId,
        createdAt: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: {
          $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
        },
        count: { $sum: 1 }
      }
    },
    {
      $sort: { _id: 1 }
    }
  ]);
  
  // Generate array for all days (including days with zero requests)
  const dailyUsage = [];
  for (let i = 0; i < days; i++) {
    const date = new Date(startDate);
    date.setUTCDate(date.getUTCDate() + i);
    const dateString = date.toISOString().split('T')[0];
    
    const dayData = dailyRequests.find(item => item._id === dateString);
    dailyUsage.push({
      date: dateString,
      count: dayData ? dayData.count : 0
    });
  }
  
  return dailyUsage;
}

module.exports = router;