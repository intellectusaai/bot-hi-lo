class EMA {
  static calculate(prices, period) {
    if (prices.length < period) {
      return null;
    }

    const multiplier = 2 / (period + 1);
    let ema = prices[0];

    for (let i = 1; i < prices.length; i++) {
      ema = (prices[i] * multiplier) + (ema * (1 - multiplier));
    }

    return ema;
  }

  static calculateSeries(prices, period) {
    if (prices.length < period) {
      return [];
    }

    const multiplier = 2 / (period + 1);
    const emaSeries = [];
    let ema = prices[0];
    emaSeries.push(ema);

    for (let i = 1; i < prices.length; i++) {
      ema = (prices[i] * multiplier) + (ema * (1 - multiplier));
      emaSeries.push(ema);
    }

    return emaSeries;
  }

  static getTrendDirection(fastEMA, slowEMA, price) {
    if (!fastEMA || !slowEMA || !price) return 'NEUTRAL';

    if (price > fastEMA && fastEMA > slowEMA) {
      return 'BULLISH';
    } else if (price < fastEMA && fastEMA < slowEMA) {
      return 'BEARISH';
    }

    return 'NEUTRAL';
  }

  static getTrendStrength(price, ema21, ema50, ema200) {
    if (!price || !ema21 || !ema50 || !ema200) return 0;

    let strength = 0;

    if (price > ema21) strength++;
    if (ema21 > ema50) strength++;
    if (ema50 > ema200) strength++;

    if (price < ema21) strength--;
    if (ema21 < ema50) strength--;
    if (ema50 < ema200) strength--;

    return strength;
  }
}

module.exports = EMA;