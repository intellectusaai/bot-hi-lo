const config = require('../config/config');
const logger = require('../utils/logger');

class RiskManager {
  constructor() {
    this.dailyPnL = 0;
    this.dailyTrades = 0;
    this.startOfDayBalance = 0;
    this.maxDrawdown = 0;
    this.peakBalance = 0;
    this.tradingEnabled = true;
    this.lastResetDate = new Date().toDateString();
  }

  checkDailyReset() {
    const today = new Date().toDateString();
    if (this.lastResetDate !== today) {
      this.resetDailyStats();
      this.lastResetDate = today;
    }
  }

  resetDailyStats() {
    this.dailyPnL = 0;
    this.dailyTrades = 0;
    this.tradingEnabled = true;
    logger.info('Daily stats reset');
  }

  updateBalance(currentBalance) {
    if (this.startOfDayBalance === 0) {
      this.startOfDayBalance = currentBalance;
      this.peakBalance = currentBalance;
    }

    if (currentBalance > this.peakBalance) {
      this.peakBalance = currentBalance;
    }

    const currentDrawdown = ((this.peakBalance - currentBalance) / this.peakBalance) * 100;
    if (currentDrawdown > this.maxDrawdown) {
      this.maxDrawdown = currentDrawdown;
    }

    this.dailyPnL = ((currentBalance - this.startOfDayBalance) / this.startOfDayBalance) * 100;
  }

  canTrade() {
    this.checkDailyReset();

    if (!this.tradingEnabled) {
      return { allowed: false, reason: 'Trading disabled by risk manager' };
    }

    if (this.dailyPnL <= -config.trading.maxDailyLoss) {
      this.tradingEnabled = false;
      return { allowed: false, reason: 'Daily loss limit reached' };
    }

    if (this.maxDrawdown >= config.trading.maxDrawdownPercent) {
      this.tradingEnabled = false;
      return { allowed: false, reason: 'Maximum drawdown exceeded (leverage adjusted)' };
    }

    if (this.dailyTrades >= 50) {
      return { allowed: false, reason: 'Daily trade limit reached' };
    }

    return { allowed: true };
  }

  validateOrder(orderParams, accountBalance, currentPositions) {
    const riskCheck = this.canTrade();
    if (!riskCheck.allowed) {
      return { valid: false, reason: riskCheck.reason };
    }

    const positionValue = parseFloat(orderParams.quantity) * parseFloat(orderParams.price || 0);
    const availableBalance = accountBalance.availableBalance;

    if (positionValue > availableBalance * 0.8) {
      return { valid: false, reason: 'Position size too large for available balance' };
    }

    const sameSymbolPositions = currentPositions.filter(pos => pos.symbol === orderParams.symbol);
    if (sameSymbolPositions.length >= 2) {
      return { valid: false, reason: 'Maximum positions for symbol reached' };
    }

    if (currentPositions.length >= config.trading.maxPositions) {
      return { valid: false, reason: 'Maximum total positions reached' };
    }

    const leverage = this.calculateLeverage(positionValue, availableBalance);
    if (leverage > 10) {
      return { valid: false, reason: 'Calculated leverage too high' };
    }

    return { valid: true };
  }

  calculatePositionSize(accountBalance, entryPrice, stopLossPrice) {
    const leverageAdjustedRisk = accountBalance * 0.02 / config.trading.leverage;
    const riskPerUnit = Math.abs(entryPrice - stopLossPrice);
    
    if (riskPerUnit === 0) {
      return config.trading.positionSize;
    }

    let calculatedSize = leverageAdjustedRisk / riskPerUnit;
    const maxSize = config.trading.positionSize * 2;
    const minSize = config.trading.positionSize * 0.5;

    calculatedSize = Math.min(calculatedSize, maxSize);
    calculatedSize = Math.max(calculatedSize, minSize);

    logger.info(`Position size calculated with ${config.trading.leverage}x leverage: ${calculatedSize}`);
    return calculatedSize;
  }

  calculateLeverage(positionValue, availableBalance) {
    const margin = positionValue * 0.1;
    return positionValue / Math.min(margin, availableBalance);
  }

  recordTrade(pnlPercent) {
    this.dailyTrades++;
    
    const tradeStats = {
      timestamp: Date.now(),
      pnl: pnlPercent,
      dailyTrades: this.dailyTrades,
      dailyPnL: this.dailyPnL
    };

    logger.info('Trade recorded:', tradeStats);
    return tradeStats;
  }

  getStopLossPrice(entryPrice, side) {
    const stopLossPercent = config.trading.stopLossPercent / 100;
    
    if (side === 'BUY' || side === 'LONG') {
      return entryPrice * (1 - stopLossPercent);
    } else {
      return entryPrice * (1 + stopLossPercent);
    }
  }

  getTakeProfitPrice(entryPrice, side) {
    const takeProfitPercent = config.trading.takeProfitPercent / 100;
    
    if (side === 'BUY' || side === 'LONG') {
      return entryPrice * (1 + takeProfitPercent);
    } else {
      return entryPrice * (1 - takeProfitPercent);
    }
  }

  getRiskMetrics() {
    return {
      dailyPnL: this.dailyPnL,
      dailyTrades: this.dailyTrades,
      maxDrawdown: this.maxDrawdown,
      tradingEnabled: this.tradingEnabled,
      peakBalance: this.peakBalance,
      startOfDayBalance: this.startOfDayBalance
    };
  }

  emergencyStop(reason) {
    this.tradingEnabled = false;
    logger.error(`Emergency stop activated: ${reason}`);
    return {
      stopped: true,
      reason,
      timestamp: Date.now()
    };
  }
}

module.exports = RiskManager;