const express = require('express');
const StrategyGenerator = require('../services/strategyGenerator');
const DataProcessor = require('../services/dataProcessor');

const router = express.Router();

/**
 * Generate strategy code
 */
router.post('/generate', async (req, res) => {
  try {
    const {
      strategyDescription,
      errorFeedback = null,
      targets = {}
    } = req.body;

    if (!strategyDescription) {
      return res.status(400).json({ error: 'Strategy description is required' });
    }

    const generator = new StrategyGenerator();
    const code = await generator.generateStrategyCode(
      strategyDescription,
      errorFeedback,
      targets
    );

    if (!code) {
      return res.status(500).json({ error: 'Failed to generate strategy code' });
    }

    res.json({
      message: 'Strategy code generated successfully',
      code,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Test strategy with data
 */
router.post('/test', async (req, res) => {
  try {
    const {
      code,
      data,
      strategyDescription,
      optimizationConfig = {}
    } = req.body;

    if (!code || !data) {
      return res.status(400).json({ error: 'Strategy code and data are required' });
    }

    const generator = new StrategyGenerator();
    const maxAttempts = optimizationConfig.maxAttempts || 3;
    let attempt = 0;
    let bestResult = null;
    let bestPerformance = null;
    let bestCode = code;
    let currentCode = code;

    // Stage 1: Ensure the code runs (fix errors if needed)
    while (attempt < maxAttempts) {
      attempt++;

      // Execute strategy
      const { result, error } = generator.executeStrategy(currentCode, data);

      if (!error && result) {
        // Validate signals format
        try {
          DataProcessor.validateSignals(result);
          
          // Calculate performance
          const performance = DataProcessor.calculatePerformance(result);
          
          if (performance) {
            bestResult = result;
            bestPerformance = performance;
            bestCode = currentCode;
            break;
          } else {
            throw new Error('Performance calculation failed');
          }
        } catch (validationError) {
          if (attempt < maxAttempts) {
            // Try to fix validation errors
            const correctedCode = await generator.generateStrategyCode(
              strategyDescription,
              `Validation error: ${validationError.message}. Previous code: ${currentCode}`,
              optimizationConfig.targets || {}
            );
            
            if (correctedCode) {
              currentCode = correctedCode;
              continue;
            }
          }
          return res.status(400).json({ 
            error: `Strategy validation failed: ${validationError.message}`,
            attempt,
            code: currentCode
          });
        }
      } else {
        // Handle execution error
        if (attempt < maxAttempts) {
          // Try to fix execution errors
          const correctedCode = await generator.generateStrategyCode(
            strategyDescription,
            `Execution error: ${error}. Previous code: ${currentCode}`,
            optimizationConfig.targets || {}
          );
          
          if (correctedCode) {
            currentCode = correctedCode;
            continue;
          }
        }
        
        return res.status(400).json({ 
          error: `Strategy execution failed: ${error}`,
          attempt,
          code: currentCode
        });
      }
    }

    if (!bestResult || !bestPerformance) {
      return res.status(500).json({ 
        error: 'Failed to execute strategy after maximum attempts',
        attempts: maxAttempts
      });
    }

    let finalCode = bestCode;
    let finalResult = bestResult;
    let finalPerformance = bestPerformance;

    // Stage 2: Profitability iteration (optional)
    const {
      enableProfitabilityIteration = true,
      maxProfitabilityIterations = 2,
      targets = {}
    } = optimizationConfig;

    if (enableProfitabilityIteration && maxProfitabilityIterations > 0) {
      let improvements = 0;

      for (let i = 1; i <= maxProfitabilityIterations; i++) {
        const feedback = `The previous strategy executed successfully but may need improvement. 
Here are the performance metrics: Total Return=${finalPerformance.totalReturn.toFixed(2)}%, 
Win Rate=${finalPerformance.winRate.toFixed(2)}%, Sharpe=${finalPerformance.sharpeRatio.toFixed(3)}, 
Max Drawdown=${finalPerformance.maxDrawdown.toFixed(2)}%. 
Please aim to meet targets: Total Return >= ${targets.minReturn || 10}%, Sharpe >= ${targets.minSharpe || 1.0}, Max Drawdown <= ${targets.maxDrawdown || 30}%. 
Improve profitability and risk-adjusted returns by tuning parameters, adding/adjusting trend filters, 
and ensuring risk management is coherent. Keep the same function signature.`;

        const improvedCode = await generator.generateStrategyCode(
          strategyDescription,
          feedback,
          targets
        );

        if (!improvedCode) break;

        const { result: newResult, error: newError } = generator.executeStrategy(improvedCode, data);
        
        if (!newError && newResult) {
          try {
            DataProcessor.validateSignals(newResult);
            const newPerformance = DataProcessor.calculatePerformance(newResult);
            
            if (newPerformance) {
              // Check if this is better
              const isBetter = newPerformance.totalReturn > finalPerformance.totalReturn;
              const meetsTargets = (
                newPerformance.totalReturn >= (targets.minReturn || -Infinity) &&
                newPerformance.sharpeRatio >= (targets.minSharpe || -Infinity) &&
                newPerformance.maxDrawdown >= (targets.maxDrawdown || Infinity)
              );

              if (isBetter || meetsTargets) {
                improvements++;
                finalCode = improvedCode;
                finalResult = newResult;
                finalPerformance = newPerformance;

                if (meetsTargets) {
                  break; // Early stop if targets met
                }
              }
            }
          } catch (validationError) {
            console.warn(`Profitability iteration ${i} validation failed:`, validationError.message);
          }
        }
      }
    }

    // Generate Pine Script if requested
    let pineScript = null;
    if (optimizationConfig.generatePineScript) {
      try {
        pineScript = await generator.generatePineScript(
          finalCode,
          strategyDescription,
          finalPerformance
        );
      } catch (pineError) {
        console.warn('Pine Script generation failed:', pineError.message);
      }
    }

    res.json({
      message: 'Strategy tested successfully',
      code: finalCode,
      signals: finalResult,
      performance: finalPerformance,
      pineScript,
      metadata: {
        attempts: attempt,
        improvements: optimizationConfig.enableProfitabilityIteration ? 'enabled' : 'disabled',
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Generate Pine Script from strategy code
 */
router.post('/pine-script', async (req, res) => {
  try {
    const { code, strategyDescription, performance } = req.body;

    if (!code || !strategyDescription) {
      return res.status(400).json({ error: 'Strategy code and description are required' });
    }

    const generator = new StrategyGenerator();
    const pineScript = await generator.generatePineScript(code, strategyDescription, performance);

    if (!pineScript) {
      return res.status(500).json({ error: 'Failed to generate Pine Script' });
    }

    res.json({
      message: 'Pine Script generated successfully',
      pineScript,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Validate strategy code
 */
router.post('/validate', async (req, res) => {
  try {
    const { code, sampleData } = req.body;

    if (!code) {
      return res.status(400).json({ error: 'Strategy code is required' });
    }

    const generator = new StrategyGenerator();
    
    // If sample data is provided, test execution
    if (sampleData && Array.isArray(sampleData)) {
      const { result, error } = generator.executeStrategy(code, sampleData.slice(0, 100));
      
      if (error) {
        return res.json({
          valid: false,
          error,
          suggestions: 'Check syntax, function name should be "tradingStrategy", and ensure proper return format'
        });
      }

      try {
        DataProcessor.validateSignals(result);
        res.json({
          valid: true,
          message: 'Strategy code is valid and executable',
          sampleSignals: result.slice(0, 10)
        });
      } catch (validationError) {
        res.json({
          valid: false,
          error: validationError.message,
          suggestions: 'Ensure function returns array with objects containing: timestamp, signal (0/1/-1), price'
        });
      }
    } else {
      // Basic syntax validation
      try {
        new Function('data', code);
        res.json({
          valid: true,
          message: 'Strategy code syntax is valid'
        });
      } catch (syntaxError) {
        res.json({
          valid: false,
          error: `Syntax error: ${syntaxError.message}`,
          suggestions: 'Check JavaScript syntax and ensure function is properly defined'
        });
      }
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;