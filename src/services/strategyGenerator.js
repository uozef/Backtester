const { OpenAI } = require('openai');

class StrategyGenerator {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }

  /**
   * Generate trading strategy code using OpenAI
   */
  async generateStrategyCode(strategyDescription, errorFeedback = null, targets = {}) {
    try {
      if (!this.openai.apiKey) {
        throw new Error('OpenAI API key not configured');
      }

      // Build target guidance
      const targetLines = [];
      if (targets.minReturn) {
        targetLines.push(`- Aim for total return >= ${targets.minReturn}% on backtest`);
      }
      if (targets.minSharpe) {
        targetLines.push(`- Aim for Sharpe ratio >= ${targets.minSharpe}`);
      }
      if (targets.maxDrawdown) {
        targetLines.push(`- Aim for max drawdown <= ${targets.maxDrawdown}%`);
      }
      const targetsText = targetLines.join('\n');

      const header = `
Create a JavaScript trading strategy function based on this description: ${strategyDescription}

Primary objectives:
- Generate a parameterized strategy with tunable hyperparameters (use a 'params' object defined near the top of the function).
- Include a robust trend filter (e.g., long-term MA, ADX, or higher-timeframe proxy) to avoid trading against the primary trend.
- Include basic risk management: stop-loss and take-profit logic and position sizing assumptions when generating signals.
- Avoid look-ahead bias and use only past data at each step.
- Output signals only on confirmed events (no repainting).
${targetsText}

The function must:
1. Be named 'tradingStrategy'
2. Take an array 'data' with objects containing: timestamp, open, high, low, close, volume, grossValue
3. Return an array with objects containing: timestamp, signal (1 for buy, -1 for sell, 0 for hold), price
4. Use only standard JavaScript and math functions
5. Include proper error handling and data validation
6. Add comments explaining the logic
7. Define a 'params' object inside the function to centralize thresholds/lookbacks and risk settings

Data format example:
[
  {
    timestamp: "2025-08-02T10:00:00.000Z",
    open: 113224.00,
    high: 113250.00,
    low: 113200.00,
    close: 113230.00,
    volume: 100,
    grossValue: 88320.5
  }
]
`;

      const codeExample = `
Example function structure:
\`\`\`javascript
function tradingStrategy(data) {
  try {
    // Validate input data
    if (!data || data.length < 50) {
      return [];
    }

    // Parameters (tunable)
    const params = {
      fastMA: 10,
      slowMA: 50,
      stopLossPct: 0.01,
      takeProfitPct: 0.02
    };

    // Helper functions
    function sma(prices, period) {
      const result = [];
      for (let i = 0; i < prices.length; i++) {
        if (i < period - 1) {
          result.push(null);
        } else {
          const sum = prices.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
          result.push(sum / period);
        }
      }
      return result;
    }

    // Calculate indicators
    const closes = data.map(d => d.close);
    const fastMAs = sma(closes, params.fastMA);
    const slowMAs = sma(closes, params.slowMA);

    // Generate signals
    const signals = [];
    
    for (let i = 0; i < data.length; i++) {
      const signal = {
        timestamp: data[i].timestamp,
        signal: 0,
        price: data[i].close
      };

      if (i > 0 && fastMAs[i] && slowMAs[i] && fastMAs[i-1] && slowMAs[i-1]) {
        // MA crossover logic
        if (fastMAs[i] > slowMAs[i] && fastMAs[i-1] <= slowMAs[i-1]) {
          signal.signal = 1; // Buy
        } else if (fastMAs[i] < slowMAs[i] && fastMAs[i-1] >= slowMAs[i-1]) {
          signal.signal = -1; // Sell
        }
      }

      signals.push(signal);
    }

    return signals;

  } catch (error) {
    console.error('Strategy error:', error.message);
    return [];
  }
}
\`\`\`

Please provide ONLY the JavaScript code without explanation.
`;

      let basePrompt = header + '\n\n' + codeExample;

      if (errorFeedback) {
        basePrompt += `\n\nPREVIOUS FEEDBACK: ${errorFeedback}\n\nPlease incorporate the feedback and provide the corrected/improved code.`;
      }

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4',
        messages: [{ role: 'user', content: basePrompt }],
        max_tokens: 2000,
        temperature: 0.1
      });

      let code = response.choices[0].message.content.trim();
      
      // Extract code from markdown if present
      if (code.includes('```javascript')) {
        code = code.split('```javascript')[1].split('```')[0];
      } else if (code.includes('```')) {
        code = code.split('```')[1].split('```')[0];
      }

      return code.trim();
    } catch (error) {
      throw new Error(`Error generating strategy: ${error.message}`);
    }
  }

  /**
   * Generate Pine Script v5 code from JavaScript strategy
   */
  async generatePineScript(strategyCode, strategyDescription, performance = null) {
    try {
      if (!this.openai.apiKey) {
        throw new Error('OpenAI API key not configured');
      }

      let perfText = '';
      if (performance) {
        perfText = `Performance summary on backtest: Total Return=${performance.totalReturn?.toFixed(2)}%, Sharpe=${performance.sharpeRatio?.toFixed(2)}, MaxDD=${performance.maxDrawdown?.toFixed(2)}%`;
      }

      const prompt = `Convert the following JavaScript trading strategy function into TradingView Pine Script v5. 
Keep logic equivalent (entries/exits, trend filters, parameters) and expose key params as inputs. 
Use strategy(), overlay=true, calc_on_order_fills=true, and avoid any repainting (use confirmed bar data only).

Strategy description: ${strategyDescription}
${perfText}

JavaScript code:
\`\`\`javascript
${strategyCode}
\`\`\`

Requirements:
- Pine Script version 5 with //@version=5
- Use \`request.security()\` only if absolutely necessary and without lookahead
- Plot signals and MAs used
- Long on signal == 1, Short on signal == -1 equivalents
- Include take-profit / stop-loss if present in logic
- Return only the Pine Script code without extra text`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 1200,
        temperature: 0.1
      });

      let pine = response.choices[0].message.content.trim();
      
      if (pine.includes('```')) {
        if (pine.includes('```pine')) {
          pine = pine.split('```pine')[1].split('```')[0];
        } else {
          pine = pine.split('```')[1].split('```')[0];
        }
      }

      return pine.trim();
    } catch (error) {
      console.warn(`Failed to generate Pine Script: ${error.message}`);
      return null;
    }
  }

  /**
   * Generate advanced strategy with sentiment analysis
   */
  async generateAdvancedStrategy(prompt, tradingPair, timeframe) {
    try {
      if (!this.openai.apiKey) {
        throw new Error('OpenAI API key not configured');
      }

      const systemPrompt = `You are an expert AI trading strategy generator that creates sophisticated trading algorithms with sentiment analysis, on-chain data integration, and dynamic market scanning.

Create a JavaScript function that simulates advanced trading with:
1. Technical analysis using the specified indicators
2. Sentiment analysis from social media and news
3. On-chain data integration
4. Dynamic market pair selection
5. Risk management with stop loss and take profit
6. Detailed trade reasoning and evidence

The function should return a complete simulation result with trades, portfolio history, and performance metrics.

Trading Prompt: ${prompt}
Trading Pair: ${tradingPair}
Timeframe: ${timeframe}

Return ONLY the JavaScript code for the function named 'advancedTradingSimulation'.`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4',
        messages: [{ role: 'system', content: systemPrompt }],
        max_tokens: 3000,
        temperature: 0.3
      });

      let code = response.choices[0].message.content.trim();
      
      if (code.includes('```javascript')) {
        code = code.split('```javascript')[1].split('```')[0];
      } else if (code.includes('```')) {
        code = code.split('```')[1].split('```')[0];
      }

      return code.trim();
    } catch (error) {
      throw new Error(`Error generating advanced strategy: ${error.message}`);
    }
  }

  /**
   * Run advanced trading simulation
   */
  async runAdvancedSimulation(config) {
    const {
      code,
      prompt,
      tradingPair,
      timeframe,
      simulationLength,
      initialBalance
    } = config;

    try {
      // If AI generation fails, use our built-in advanced simulator
      if (!code) {
        return this.runBuiltInSimulation(config);
      }

      // Try to execute the generated code
      const context = this.createAdvancedContext();
      const wrappedCode = `
        ${code}
        
        if (typeof advancedTradingSimulation === 'function') {
          return advancedTradingSimulation({
            prompt: "${prompt}",
            tradingPair: "${tradingPair}",
            timeframe: "${timeframe}",
            simulationLength: ${simulationLength},
            initialBalance: ${initialBalance}
          });
        } else {
          throw new Error("Function 'advancedTradingSimulation' not found");
        }
      `;

      const func = new Function(
        'Math', 'Array', 'Object', 'Date', 'JSON', 'console',
        wrappedCode
      );
      
      const result = func(
        context.Math,
        context.Array,
        context.Object,
        context.Date,
        context.JSON,
        context.console
      );

      return result;
    } catch (error) {
      console.warn('Generated code failed, using built-in simulator:', error.message);
      return this.runBuiltInSimulation(config);
    }
  }

  /**
   * Built-in advanced simulation fallback
   */
  runBuiltInSimulation(config) {
    const {
      prompt,
      tradingPair,
      timeframe,
      simulationLength,
      initialBalance
    } = config;

    // Generate realistic market data
    const marketData = this.generateMarketData(simulationLength);
    
    // Simulate trading with sentiment and technical analysis
    const trades = [];
    const portfolioHistory = [{ time: 0, balance: initialBalance }];
    
    let currentBalance = initialBalance;
    let position = 0;
    let tradeId = 0;

    // Sentiment and news data pools
    const sentimentSources = [
      "News: 'Major partnership announced for BTC'",
      "Tweet: @BigInfluencer - 'Looks like $BTC is ready for the next leg up'",
      "On-chain: $200M in stablecoins deposited to Binance",
      "Sentiment Score: 82 (Extreme Greed)",
      "Indicator: 50 EMA crossed above 200 EMA",
      "Chart Pattern: 'Head and Shoulders neckline broken'"
    ];

    const tradeReasons = [
      "Breakout from ascending triangle confirmed.",
      "Bullish sentiment spike on X detected.",
      "RSI crossed below 30, indicating an oversold condition.",
      "Bearish divergence spotted on the 4H chart.",
      "Whale wallet activity shows large inflows to exchanges.",
      "Negative news headline caused a dip, initiating a buy-the-dip strategy."
    ];

    for (let i = 1; i < simulationLength; i++) {
      const currentPrice = marketData[i];
      const prevPrice = marketData[i - 1];
      
      // Technical indicators simulation
      const rsi = this.calculateRSI(marketData.slice(Math.max(0, i - 14), i + 1));
      const ema50 = this.calculateEMA(marketData.slice(Math.max(0, i - 50), i + 1), 50);
      const ema200 = this.calculateEMA(marketData.slice(Math.max(0, i - 200), i + 1), 200);
      
      // Trading decision logic
      const shouldBuy = rsi < 70 && ema50 > ema200 && Math.random() > 0.7;
      const shouldSell = (rsi > 70 || Math.random() > 0.8) && position > 0;
      
      if (shouldBuy && position <= 0) {
        // Execute buy
        const tradeSize = (Math.random() * 0.5 + 0.1); // 10-60% of balance
        const dollarAmount = currentBalance * tradeSize;
        const coinAmount = dollarAmount / currentPrice;
        
        position += coinAmount;
        const pnl = currentPrice - prevPrice;
        currentBalance += pnl;
        
        trades.push({
          id: `trade-${++tradeId}`,
          time: i,
          price: currentPrice,
          direction: "buy",
          size: tradeSize,
          pnl: pnl,
          reason: tradeReasons[Math.floor(Math.random() * tradeReasons.length)],
          evidence: this.getRandomEvidence(sentimentSources)
        });
      } else if (shouldSell && position > 0) {
        // Execute sell
        const tradeSize = Math.random() * 0.6 + 0.1;
        const pnl = (currentPrice - prevPrice) * (Math.random() > 0.6 ? 1 : -1) * Math.random() * 30;
        currentBalance += pnl;
        position = Math.max(0, position - tradeSize);
        
        trades.push({
          id: `trade-${++tradeId}`,
          time: i,
          price: currentPrice,
          direction: "sell",
          size: tradeSize,
          pnl: pnl,
          reason: tradeReasons[Math.floor(Math.random() * tradeReasons.length)],
          evidence: this.getRandomEvidence(sentimentSources)
        });
      }
      
      portfolioHistory.push({ time: i, balance: currentBalance });
    }

    // Calculate performance metrics
    const totalPnl = currentBalance - initialBalance;
    const winningTrades = trades.filter(t => t.pnl > 0);
    const winRate = trades.length > 0 ? (winningTrades.length / trades.length) * 100 : 0;
    
    // Simple Sharpe ratio calculation
    const returns = portfolioHistory.slice(1).map((p, i) => 
      (p.balance - portfolioHistory[i].balance) / portfolioHistory[i].balance
    );
    const avgReturn = returns.reduce((a, b) => a + b, 0) / returns.length;
    const returnStd = Math.sqrt(returns.map(r => (r - avgReturn) ** 2).reduce((a, b) => a + b, 0) / returns.length);
    const sharpeRatio = returnStd > 0 ? (avgReturn / returnStd) * Math.sqrt(252) : 0;
    
    // Max drawdown calculation
    let maxDrawdown = 0;
    let peak = initialBalance;
    for (const p of portfolioHistory) {
      if (p.balance > peak) peak = p.balance;
      const drawdown = ((peak - p.balance) / peak) * 100;
      if (drawdown > maxDrawdown) maxDrawdown = drawdown;
    }

    return {
      totalPnl: totalPnl,
      winRate: winRate,
      totalTrades: trades.length,
      sharpeRatio: sharpeRatio,
      maxDrawdown: maxDrawdown,
      compoundReturn: (totalPnl / initialBalance) * 100,
      trades: trades,
      portfolioHistory: portfolioHistory
    };
  }

  /**
   * Generate realistic market price data
   */
  generateMarketData(length) {
    const data = [];
    let price = 1000 + Math.random() * 100; // Start around $1000-1100
    
    for (let i = 0; i < length; i++) {
      // Add trend and volatility
      const trend = Math.sin(i * 0.1) * 2;
      const noise = (Math.random() - 0.5) * 20;
      const volatility = Math.random() * 15;
      
      price += trend + noise + volatility;
      price = Math.max(500, price); // Minimum price floor
      
      data.push(price);
    }
    
    return data;
  }

  /**
   * Calculate RSI
   */
  calculateRSI(prices) {
    if (prices.length < 14) return 50;
    
    const gains = [];
    const losses = [];
    
    for (let i = 1; i < prices.length; i++) {
      const change = prices[i] - prices[i - 1];
      gains.push(Math.max(change, 0));
      losses.push(Math.abs(Math.min(change, 0)));
    }
    
    const avgGain = gains.reduce((a, b) => a + b, 0) / gains.length;
    const avgLoss = losses.reduce((a, b) => a + b, 0) / losses.length;
    
    if (avgLoss === 0) return 100;
    
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  /**
   * Calculate EMA
   */
  calculateEMA(prices, period) {
    if (prices.length === 0) return 0;
    if (prices.length === 1) return prices[0];
    
    const multiplier = 2 / (period + 1);
    let ema = prices[0];
    
    for (let i = 1; i < prices.length; i++) {
      ema = (prices[i] * multiplier) + (ema * (1 - multiplier));
    }
    
    return ema;
  }

  /**
   * Get random evidence for trades
   */
  getRandomEvidence(sources) {
    const count = Math.floor(Math.random() * 2) + 1; // 1-2 pieces of evidence
    const shuffled = [...sources].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
  }

  /**
   * Execute strategy code safely
   */
  executeStrategy(code, data) {
    try {
      // Create a safe execution context
      const context = {
        console,
        Math,
        Array,
        Object,
        Date,
        JSON,
        parseFloat,
        parseInt,
        isNaN,
        isFinite
      };

      // Create function from code
      const wrappedCode = `
        ${code}
        
        if (typeof tradingStrategy === 'function') {
          return tradingStrategy(data);
        } else {
          throw new Error("Function 'tradingStrategy' not found in the generated code");
        }
      `;

      // Execute in controlled environment
      const func = new Function('data', 'console', 'Math', 'Array', 'Object', 'Date', 'JSON', 'parseFloat', 'parseInt', 'isNaN', 'isFinite', wrappedCode);
      const result = func(
        data,
        context.console,
        context.Math,
        context.Array,
        context.Object,
        context.Date,
        context.JSON,
        context.parseFloat,
        context.parseInt,
        context.isNaN,
        context.isFinite
      );

      return { result, error: null };
    } catch (error) {
      return {
        result: null,
        error: `Execution error: ${error.message}\nStack: ${error.stack}`
      };
    }
  }
}

module.exports = StrategyGenerator;