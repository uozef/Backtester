# AI Trading Strategy Tester

A Node.js web application that uses AI to generate and backtest trading strategies on Bitcoin data. This project converts the original Python Streamlit application to a modern Node.js web application with Express backend and vanilla JavaScript frontend.

## Features

- 🤖 **AI-Powered Strategy Generation**: Uses OpenAI GPT-4 to generate trading strategies based on natural language descriptions
- 📊 **Advanced Backtesting**: Comprehensive backtesting with performance metrics including Sharpe ratio, maximum drawdown, and win rate
- 📈 **Interactive Charts**: Real-time visualization of equity curves, price charts with signals, and position tracking
- ⚡ **Multiple Timeframes**: Support for 1m, 5m, 15m, 30m, 1h, 4h, and daily timeframes
- 🔧 **Strategy Optimization**: Automatic profitability iteration to improve strategy performance
- 📜 **Pine Script Generation**: Automatic conversion to TradingView Pine Script v5
- 📁 **File Upload**: Drag & drop CSV file upload for custom datasets
- 🎯 **Target-Based Optimization**: Set specific targets for returns, Sharpe ratio, and maximum drawdown

## Technology Stack

- **Backend**: Node.js, Express.js
- **Frontend**: Vanilla JavaScript, HTML5, CSS3
- **Charts**: Plotly.js
- **AI**: OpenAI GPT-4 API
- **Data Processing**: CSV parsing and OHLCV resampling
- **File Upload**: Multer for handling CSV uploads

## Installation

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd ai-trading-strategy-tester
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Set up environment variables**:
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` and add your OpenAI API key:
   ```bash
   OPENAI_API_KEY=your_openai_api_key_here
   ```

4. **Create data directory**:
   ```bash
   mkdir data
   ```

5. **Start the server**:
   ```bash
   # Development mode with auto-restart
   npm run dev
   
   # Production mode
   npm start
   ```

6. **Open your browser**:
   Navigate to `http://localhost:3000`

## Usage

### 1. Data Setup

#### Option A: Upload CSV File
- Drag and drop a CSV file or click to upload
- CSV should contain columns: `timestamp`, `price`, `size`, `grossValue`
- Timestamp should be in Unix timestamp format

#### Option B: Use Existing Files
- Place CSV files in the `data/` directory
- Files should contain "BTC" in the filename
- Select from the dropdown in the sidebar

### 2. Configure Settings

- **Timeframe**: Choose from 1 minute to 1 day
- **Optimization**: Enable/disable profitability iteration
- **Targets**: Set minimum return, Sharpe ratio, and maximum drawdown targets

### 3. Generate Strategy

1. Enter a natural language description of your trading strategy
   ```
   Example: "Buy when RSI is below 30 and price is above 20-period moving average. 
   Sell when RSI is above 70 or price drops below 20-period moving average."
   ```

2. Click "Generate Strategy Code"
3. Review the generated JavaScript code
4. Click "Test Strategy" to run the backtest

### 4. Analyze Results

- **Performance Metrics**: View total return, win rate, Sharpe ratio, etc.
- **Charts**: Interactive equity curve, price chart with signals, position tracking
- **Pine Script**: Auto-generated TradingView script for live trading

## API Endpoints

### Trading Strategy Execution
- `POST /api/strategy/execute-trading-strategy` - **Main endpoint for frontend integration**
- `POST /api/strategy/simulate` - Advanced simulation with full control
- `POST /api/strategy/generate` - Generate strategy code only
- `POST /api/strategy/test` - Test strategy with uploaded data
- `POST /api/strategy/pine-script` - Generate Pine Script
- `POST /api/strategy/validate` - Validate strategy code

### Data Management
- `GET /api/data/files` - List available CSV files
- `POST /api/data/upload` - Upload new CSV file
- `POST /api/data/load` - Load and resample data
- `GET /api/data/preview/:filename` - Preview CSV data
- `DELETE /api/data/files/:filename` - Delete CSV file

### Main Trading Strategy Endpoint

**Endpoint:** `POST /api/strategy/execute-trading-strategy`

**Request Format:**
```json
[{
  "prompt": "On the 4-hour chart for BTC/USDT, execute a long trade when the 50-period EMA crosses above the 200-period EMA. Set a stop loss 2% below the entry price and a take profit at a 4% gain. Only take trades if the RSI (14) is below 70.",
  "tradingPair": "AI_DECIDES", // or "BTC/USDT", "ETH/USDT", etc.
  "timeframe": "sentiment_driven" // or "1h", "4h", "1d"
}]
```

**Response Format:**
```json
[{
  "success": true,
  "data": {
    "totalPnl": 312.63,
    "winRate": 63.06,
    "totalTrades": 51,
    "sharpeRatio": 1.063,
    "maxDrawdown": 4.79,
    "compoundReturn": 31.26,
    "trades": [{
      "id": "trade-4",
      "time": 4,
      "price": 1006.60,
      "direction": "buy",
      "size": 0.367,
      "pnl": 6.60,
      "reason": "Breakout from ascending triangle confirmed.",
      "evidence": ["News: 'Major partnership announced for BTC'", "Chart Pattern: 'Head and Shoulders neckline broken'"]
    }],
    "portfolioHistory": [{
      "time": 0,
      "balance": 1000
    }]
  }
}]
```

## CSV Data Format

Your CSV files should contain the following columns:

| Column | Type | Description |
|--------|------|-------------|
| `timestamp` | Integer | Unix timestamp |
| `price` | Float | Trade price |
| `size` | Float | Trade size/volume |
| `grossValue` | Float | Gross value of trade |

Example:
```csv
timestamp,price,size,grossValue
1691236800,29500.0,0.1,2950.0
1691236860,29510.0,0.05,1475.5
```

## Performance Metrics

The backtester calculates the following metrics:

- **Total Return**: Overall percentage return
- **Total Trades**: Number of trades executed
- **Winning Trades**: Number of profitable trades
- **Win Rate**: Percentage of winning trades
- **Sharpe Ratio**: Risk-adjusted return metric
- **Maximum Drawdown**: Largest peak-to-trough decline
- **Final Equity**: End portfolio value

## Strategy Code Structure

Generated strategies follow this structure:

```javascript
function tradingStrategy(data) {
  // Parameters (tunable)
  const params = {
    fastMA: 10,
    slowMA: 50,
    stopLossPct: 0.01,
    takeProfitPct: 0.02
  };

  // Strategy logic
  // ...

  // Return signals array
  return signals; // [{timestamp, signal, price}]
}
```

## Development

### Project Structure
```
├── server.js              # Main server file
├── package.json           # Dependencies
├── .env.example          # Environment template
├── README.md             # This file
├── public/
│   └── index.html        # Frontend application
├── src/
│   ├── routes/
│   │   ├── data.js       # Data management routes
│   │   └── strategy.js   # Strategy testing routes
│   └── services/
│       ├── dataProcessor.js    # Data processing utilities
│       └── strategyGenerator.js # AI strategy generation
└── data/                 # CSV data files
```

### Adding New Features

1. **New API Endpoints**: Add routes in `src/routes/`
2. **Data Processing**: Extend `src/services/dataProcessor.js`
3. **AI Features**: Modify `src/services/strategyGenerator.js`
4. **Frontend**: Update `public/index.html`

### Testing

```bash
npm test
```

## Deployment

### Production Setup

1. Set `NODE_ENV=production` in your `.env` file
2. Use a process manager like PM2:
   ```bash
   npm install -g pm2
   pm2 start server.js --name "trading-tester"
   ```

### Docker (Optional)

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

## Troubleshooting

### Common Issues

1. **OpenAI API Key Error**
   - Ensure your API key is set in `.env`
   - Check API key permissions and credits

2. **CSV Upload Fails**
   - Verify CSV format and column names
   - Check file size (max 100MB)
   - Ensure timestamps are Unix format

3. **Strategy Generation Fails**
   - Check OpenAI API status
   - Verify your description is clear
   - Try regenerating the code

4. **Charts Not Loading**
   - Check browser console for errors
   - Ensure Plotly.js is loading correctly

### Logs

Check server logs for detailed error information:
```bash
# Development
npm run dev

# Production with PM2
pm2 logs trading-tester
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Commit changes: `git commit -am 'Add feature'`
4. Push to branch: `git push origin feature-name`
5. Submit a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- Original Python Streamlit implementation
- OpenAI for GPT-4 API
- Plotly.js for interactive charts
- Express.js and Node.js communities