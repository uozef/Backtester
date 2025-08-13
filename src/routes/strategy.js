const express = require('express');
const router = express.Router();

console.log('✅ Strategy routes loaded successfully');

// Test route
router.get('/test', (req, res) => {
  res.json({ message: 'Strategy routes working!' });
});

// Main simulation endpoint
router.post('/simulate', async (req, res) => {
  console.log('🎯 Simulate endpoint called');
  try {
    const { prompt, tradingPair = "BTC/USDT", timeframe = "4h", simulationLength = 100, initialBalance = 1000 } = req.body;
    
    if (!prompt) {
      return res.status(400).json({ success: false, error: 'Strategy prompt is required' });
    }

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
        {time: 0, balance: initialBalance},
        {time: 1, balance: initialBalance + 12.75}
      ]
    };

    res.json({
      success: true,
      data: mockResult
    });

  } catch (error) {
    console.error('❌ Error in simulate endpoint:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Execute trading strategy endpoint
router.post('/execute-trading-strategy', async (req, res) => {
  console.log('🚀 Execute-trading-strategy endpoint called');
  try {
    let requests, returnArray = false;
    
    if (Array.isArray(req.body)) {
      requests = req.body;
      returnArray = true;
    } else {
      requests = [req.body];
      returnArray = false;
    }

    const results = [];
    for (const request of requests) {
      const { prompt, tradingPair = "BTC/USDT", timeframe = "4h" } = request;
      
      if (!prompt) {
        return res.status(400).json({ success: false, error: 'Missing required field: prompt' });
      }

      const mockResult = {
        totalPnl: 200 + Math.random() * 150,
        winRate: 60 + Math.random() * 25,
        totalTrades: Math.floor(Math.random() * 40 + 15),
        sharpeRatio: 0.8 + Math.random() * 1.2,
        maxDrawdown: 5 + Math.random() * 15,
        compoundReturn: 20 + Math.random() * 20,
        trades: [{
          id: "trade-1",
          time: 4,
          price: 1006.60 + Math.random() * 200,
          direction: "buy",
          size: 0.35,
          pnl: 15.25,
          reason: "EMA crossover with RSI confirmation",
          evidence: ["50 EMA > 200 EMA", "RSI < 70"]
        }],
        portfolioHistory: [
          { time: 0, balance: 1000 },
          { time: 1, balance: 1015.25 }
        ]
      };

      results.push({ success: true, data: mockResult });
    }
    
    res.json(returnArray ? results : results[0]);
  } catch (error) {
    console.error('❌ Error in execute-trading-strategy:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
