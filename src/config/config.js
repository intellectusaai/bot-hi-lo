require('dotenv').config();

const config = {
  binance: {
    apiKey: process.env.BINANCE_API_KEY,
    secretKey: process.env.BINANCE_SECRET_KEY,
    testnet: process.env.USE_TESTNET === 'true'
  },
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN,
    chatId: process.env.TELEGRAM_CHAT_ID
  },
  trading: {
    symbol: process.env.SYMBOL || 'BTCUSDT',
    positionSize: parseFloat(process.env.POSITION_SIZE) || 0.01,
    maxPositions: parseInt(process.env.MAX_POSITIONS) || 2,
    leverage: parseInt(process.env.LEVERAGE) || 5,
    stopLossPercent: parseFloat(process.env.STOP_LOSS_PERCENT) || 0.8,
    takeProfitPercent: parseFloat(process.env.TAKE_PROFIT_PERCENT) || 2.0,
    maxDailyLoss: parseFloat(process.env.MAX_DAILY_LOSS) || 4,
    positionSizePercent: parseFloat(process.env.POSITION_SIZE_PERCENT) || 3,
    riskRewardRatio: parseFloat(process.env.RISK_REWARD_RATIO) || 2.5,
    maxDrawdownPercent: parseFloat(process.env.MAX_DRAWDOWN_PERCENT) || 8
  },
  strategy: {
    interval: process.env.INTERVAL || '15m',
    confirmationInterval: process.env.CONFIRMATION_INTERVAL || '1h',
    
    rsiPeriod: parseInt(process.env.RSI_PERIOD) || 14,
    rsiOversold: parseInt(process.env.RSI_OVERSOLD) || 35,
    rsiOverbought: parseInt(process.env.RSI_OVERBOUGHT) || 65,
    
    bbPeriod: parseInt(process.env.BB_PERIOD) || 20,
    bbDeviation: parseFloat(process.env.BB_DEVIATION) || 2,
    
    emaFast: parseInt(process.env.EMA_FAST) || 21,
    emaSlow: parseInt(process.env.EMA_SLOW) || 50,
    ema200: parseInt(process.env.EMA_200) || 200,
    
    macdFast: parseInt(process.env.MACD_FAST) || 12,
    macdSlow: parseInt(process.env.MACD_SLOW) || 26,
    macdSignal: parseInt(process.env.MACD_SIGNAL) || 9,
    
    atrPeriod: parseInt(process.env.ATR_PERIOD) || 14,
    atrMultiplier: parseFloat(process.env.ATR_MULTIPLIER) || 1.5,
    
    volumeMA: parseInt(process.env.VOLUME_MA) || 20,
    volumeThreshold: parseFloat(process.env.VOLUME_THRESHOLD) || 1.2,
    
    minScoreEntry: parseInt(process.env.MIN_SCORE_ENTRY) || 4,
    minTimeBetweenTrades: parseInt(process.env.MIN_TIME_BETWEEN_TRADES) || 300000
  }
};

module.exports = config;