class ATR {
  static calculate(priceData, period = 14) {
    if (!priceData || priceData.length < period + 1) {
      return null;
    }

    const trueRanges = [];

    for (let i = 1; i < priceData.length; i++) {
      const current = priceData[i];
      const previous = priceData[i - 1];

      const highLow = current.high - current.low;
      const highClose = Math.abs(current.high - previous.close);
      const lowClose = Math.abs(current.low - previous.close);

      const trueRange = Math.max(highLow, highClose, lowClose);
      trueRanges.push(trueRange);
    }

    if (trueRanges.length < period) {
      return null;
    }

    let atr = trueRanges.slice(0, period).reduce((sum, tr) => sum + tr, 0) / period;

    for (let i = period; i < trueRanges.length; i++) {
      atr = ((atr * (period - 1)) + trueRanges[i]) / period;
    }

    return atr;
  }

  static calculateFromPrices(prices, period = 14) {
    if (prices.length < period + 1) {
      return null;
    }

    const priceData = [];
    for (let i = 0; i < prices.length; i++) {
      priceData.push({
        high: prices[i],
        low: prices[i],
        close: prices[i]
      });
    }

    const trueRanges = [];
    for (let i = 1; i < prices.length; i++) {
      const trueRange = Math.abs(prices[i] - prices[i - 1]);
      trueRanges.push(trueRange);
    }

    if (trueRanges.length < period) {
      return null;
    }

    let atr = trueRanges.slice(0, period).reduce((sum, tr) => sum + tr, 0) / period;

    for (let i = period; i < trueRanges.length; i++) {
      atr = ((atr * (period - 1)) + trueRanges[i]) / period;
    }

    return atr;
  }

  static getStopLossPrice(entryPrice, atr, multiplier = 2.0, side = 'LONG') {
    if (!entryPrice || !atr) return null;

    const stopDistance = atr * multiplier;

    if (side === 'LONG' || side === 'BUY') {
      return entryPrice - stopDistance;
    } else {
      return entryPrice + stopDistance;
    }
  }

  static getTakeProfitPrice(entryPrice, stopLossPrice, ratio = 2.5) {
    if (!entryPrice || !stopLossPrice) return null;

    const riskDistance = Math.abs(entryPrice - stopLossPrice);
    const rewardDistance = riskDistance * ratio;

    if (entryPrice > stopLossPrice) {
      return entryPrice + rewardDistance;
    } else {
      return entryPrice - rewardDistance;
    }
  }

  static getVolatilityLevel(atr, prices, period = 20) {
    if (!atr || !prices || prices.length < period) {
      return 'NORMAL';
    }

    const recentPrices = prices.slice(-period);
    const avgPrice = recentPrices.reduce((sum, price) => sum + price, 0) / period;
    const atrPercent = (atr / avgPrice) * 100;

    if (atrPercent > 3) {
      return 'HIGH';
    } else if (atrPercent < 1) {
      return 'LOW';
    }

    return 'NORMAL';
  }

  static getPositionSizeAdjustment(volatilityLevel, baseSize = 1.0) {
    switch (volatilityLevel) {
      case 'HIGH':
        return baseSize * 0.7;
      case 'LOW':
        return baseSize * 1.3;
      default:
        return baseSize;
    }
  }
}

module.exports = ATR;