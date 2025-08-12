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