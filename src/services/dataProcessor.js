const fs = require('fs').promises;
const csv = require('csv-parser');
const moment = require('moment');
const _ = require('lodash');
const { createReadStream } = require('fs');

class DataProcessor {
  /**
   * Load and parse tick data from CSV
   */
  static async loadTickData(filePath) {
    try {
      const data = [];
      
      return new Promise((resolve, reject) => {
        createReadStream(filePath)
          .pipe(csv())
          .on('data', (row) => {
            try {
              const timestamp = moment.unix(parseInt(row.timestamp));
              data.push({
                timestamp: timestamp.toISOString(),
                price: parseFloat(row.price),
                size: parseFloat(row.size || 0),
                grossValue: parseFloat(row.grossValue || 0)
              });
            } catch (error) {
              console.warn(`Skipping invalid row:`, row);
            }
          })
          .on('end', () => {
            // Sort by timestamp
            data.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            resolve(data);
          })
          .on('error', reject);
      });
    } catch (error) {
      throw new Error(`Error loading data: ${error.message}`);
    }
  }

  /**
   * Get available CSV files in data directory
   */
  static async getAvailableDataFiles() {
    try {
      const files = await fs.readdir('./data');
      return files.filter(f => f.endsWith('.csv') && f.toUpperCase().includes('BTC'));
    } catch (error) {
      console.error('Error reading data directory:', error);
      return [];
    }
  }

  /**
   * Resample tick data to different timeframes
   */
  static resampleTickData(data, timeframe) {
    try {
      if (!data || data.length === 0) {
        throw new Error('No data provided for resampling');
      }

      // Convert timeframe to minutes
      const timeframeMap = {
        '1T': 1,
        '5T': 5,
        '15T': 15,
        '30T': 30,
        '1H': 60,
        '4H': 240,
        '1D': 1440
      };

      const minutes = timeframeMap[timeframe];
      if (!minutes) {
        throw new Error(`Unsupported timeframe: ${timeframe}`);
      }

      // Group data by time buckets
      const buckets = {};
      
      data.forEach(tick => {
        const timestamp = moment(tick.timestamp);
        const bucketTime = timestamp.clone()
          .startOf('minute')
          .subtract(timestamp.minute() % minutes, 'minutes')
          .toISOString();

        if (!buckets[bucketTime]) {
          buckets[bucketTime] = [];
        }
        buckets[bucketTime].push(tick);
      });

      // Create OHLCV data
      const ohlcv = [];
      
      Object.keys(buckets).sort().forEach(bucketTime => {
        const bucket = buckets[bucketTime];
        
        if (bucket.length === 0) return;

        // Sort bucket by timestamp
        bucket.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        const ohlcvBar = {
          timestamp: bucketTime,
          open: bucket[0].price,
          high: Math.max(...bucket.map(t => t.price)),
          low: Math.min(...bucket.map(t => t.price)),
          close: bucket[bucket.length - 1].price,
          volume: bucket.reduce((sum, t) => sum + (t.size || 0), 0),
          grossValue: bucket.reduce((sum, t) => sum + (t.grossValue || 0), 0)
        };

        ohlcv.push(ohlcvBar);
      });

      return ohlcv;
    } catch (error) {
      throw new Error(`Error resampling data: ${error.message}`);
    }
  }

  /**
   * Calculate strategy performance metrics
   */
  static calculatePerformance(signals, initialCapital = 10000) {
    try {
      if (!signals || signals.length === 0) {
        return null;
      }

      // Calculate returns
      const results = signals.map((signal, i) => ({
        ...signal,
        position: signals.slice(0, i + 1).reduce((sum, s) => sum + s.signal, 0),
        returns: i > 0 ? (signal.price - signals[i - 1].price) / signals[i - 1].price : 0
      }));

      // Calculate strategy returns
      results.forEach((result, i) => {
        const prevPosition = i > 0 ? results[i - 1].position : 0;
        result.strategyReturns = result.returns * prevPosition;
      });

      // Calculate cumulative returns
      let cumulativeReturn = 1;
      results.forEach(result => {
        cumulativeReturn *= (1 + result.strategyReturns);
        result.cumulativeReturns = cumulativeReturn;
        result.equityCurve = initialCapital * cumulativeReturn;
      });

      // Performance metrics
      const trades = results.filter(r => r.signal !== 0);
      const winningTrades = results.filter(r => r.signal !== 0 && r.strategyReturns > 0);
      const totalReturn = cumulativeReturn - 1;
      const winRate = trades.length > 0 ? winningTrades.length / trades.length : 0;

      // Sharpe ratio (annualized)
      const strategyReturns = results.map(r => r.strategyReturns);
      const avgReturn = _.mean(strategyReturns);
      const stdReturn = this.standardDeviation(strategyReturns);
      const sharpeRatio = stdReturn !== 0 ? (avgReturn / stdReturn) * Math.sqrt(365) : 0;

      // Maximum drawdown
      const equityCurve = results.map(r => r.equityCurve);
      let runningMax = equityCurve[0];
      let maxDrawdown = 0;

      equityCurve.forEach(equity => {
        runningMax = Math.max(runningMax, equity);
        const drawdown = (equity - runningMax) / runningMax;
        maxDrawdown = Math.min(maxDrawdown, drawdown);
      });

      return {
        totalReturn: totalReturn * 100,
        totalTrades: trades.length,
        winningTrades: winningTrades.length,
        winRate: winRate * 100,
        sharpeRatio,
        maxDrawdown: maxDrawdown * 100,
        finalEquity: results[results.length - 1].equityCurve,
        equityCurve: results.map(r => ({
          timestamp: r.timestamp,
          equityCurve: r.equityCurve,
          position: r.position
        }))
      };
    } catch (error) {
      throw new Error(`Error calculating performance: ${error.message}`);
    }
  }

  /**
   * Calculate standard deviation
   */
  static standardDeviation(values) {
    const mean = _.mean(values);
    const squaredDiffs = values.map(value => Math.pow(value - mean, 2));
    const avgSquaredDiff = _.mean(squaredDiffs);
    return Math.sqrt(avgSquaredDiff);
  }

  /**
   * Validate strategy signals format
   */
  static validateSignals(signals) {
    if (!Array.isArray(signals)) {
      throw new Error('Signals must be an array');
    }

    const requiredFields = ['timestamp', 'signal', 'price'];
    
    signals.forEach((signal, i) => {
      requiredFields.forEach(field => {
        if (!(field in signal)) {
          throw new Error(`Missing field '${field}' in signal ${i}`);
        }
      });

      if (![0, 1, -1].includes(signal.signal)) {
        throw new Error(`Invalid signal value ${signal.signal} at index ${i}. Must be 0, 1, or -1`);
      }

      if (typeof signal.price !== 'number' || isNaN(signal.price)) {
        throw new Error(`Invalid price ${signal.price} at index ${i}`);
      }
    });

    return true;
  }
}

module.exports = DataProcessor;