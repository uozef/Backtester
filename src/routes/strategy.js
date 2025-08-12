const express = require('express');
const router = express.Router();

console.log('Strategy routes file loaded');

/**
 * Execute trading strategy - Main endpoint
 */
router.post('/execute-trading-strategy', async (req, res) => {
  console.log('Execute trading strategy endpoint hit');
  try {
    let requests;
    let returnArray = false;

    if (Array.isArray(req.body)) {
      requests = req.body;
      returnArray = true;
    } else if (req.body && typeof req.body === 'object') {
      requests = [req.body];
      returnArray = false;
    } else {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid request format' 
      });
    }

    const results = [];
    for (const request of requests) {
      const { prompt, tradingPair = "BTC/USDT", timeframe = "4h" } = request;
      
      if (!prompt) {
        return res.status(400).json({ success: false, error: 'Missing required field: prompt' });
      }

      // Simple mock response
      const mockResult = {
        totalPnl: 156.23 + Math.random() * 100,
        winRate: 58.33 + Math.random() * 20,
        totalTrades: Math.floor(Math.random() * 30 + 20),
        sharpeRatio: 0.847 + Math.random() * 0.5,
        maxDrawdown: 8.45 + Math.random() * 10,
        compoundReturn: 15.62 + Math.random() * 15,
        trades: [{
          id: "trade-1",
          time: 5,
          price: 1025.50 + Math.random() * 100,
          direction: "buy",
          size: 0.35,
          pnl: 12.75 + Math.random() * 10,
          reason: "EMA crossover confirmed with RSI below 70",
          evidence: ["Technical: 50 EMA crossed above 200 EMA", "Sentiment: Bullish news flow"]
        }],
        portfolioHistory: [
          {time: 0, balance: 1000},
          {time: 1, balance: 1012.75}
        ]
      };

      results.push({ success: true, data: mockResult });
    }
    
    res.json(returnArray ? results : results[0]);
  } catch (error) {
    console.error('Error in execute-trading-strategy:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Test endpoint
 */
router.get('/test', (req, res) => {
  res.json({ message: 'Strategy routes working' });
});

module.exports = router;
