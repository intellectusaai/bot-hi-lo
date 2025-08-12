class RSI {
  static calculate(prices, period = 14) {
    if (prices.length < period + 1) {
      return null;
    }

    const gains = [];
    const losses = [];

    for (let i = 1; i < prices.length; i++) {
      const difference = prices[i] - prices[i - 1];
      gains.push(difference > 0 ? difference : 0);
      losses.push(difference < 0 ? Math.abs(difference) : 0);
    }

    if (gains.length < period) {
      return null;
    }

    let avgGain = gains.slice(0, period).reduce((sum, gain) => sum + gain, 0) / period;
    let avgLoss = losses.slice(0, period).reduce((sum, loss) => sum + loss, 0) / period;

    for (let i = period; i < gains.length; i++) {
      avgGain = ((avgGain * (period - 1)) + gains[i]) / period;
      avgLoss = ((avgLoss * (period - 1)) + losses[i]) / period;
    }

    if (avgLoss === 0) return 100;

    const rs = avgGain / avgLoss;
    const rsi = 100 - (100 / (1 + rs));

    return rsi;
  }

  static getSignal(rsi, oversold = 30, overbought = 70) {
    if (rsi === null || rsi === undefined) return 'NEUTRAL';

    if (rsi <= oversold) {
      return 'BUY';
    } else if (rsi >= overbought) {
      return 'SELL';
    }

    return 'NEUTRAL';
  }

  static isDivergence(prices, rsiValues, lookback = 5) {
    if (prices.length < lookback || rsiValues.length < lookback) {
      return { bullish: false, bearish: false };
    }

    const recentPrices = prices.slice(-lookback);
    const recentRSI = rsiValues.slice(-lookback);

    const pricesTrend = this.getTrend(recentPrices);
    const rsiTrend = this.getTrend(recentRSI);

    return {
      bullish: pricesTrend === 'DOWN' && rsiTrend === 'UP',
      bearish: pricesTrend === 'UP' && rsiTrend === 'DOWN'
    };
  }

  static getTrend(values) {
    const first = values[0];
    const last = values[values.length - 1];
    
    if (last > first) return 'UP';
    if (last < first) return 'DOWN';
    return 'NEUTRAL';
  }
}

module.exports = RSI;