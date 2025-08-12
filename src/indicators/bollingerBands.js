class BollingerBands {
  static calculate(prices, period = 20, deviation = 2) {
    if (prices.length < period) {
      return null;
    }

    const recentPrices = prices.slice(-period);
    const sma = this.calculateSMA(recentPrices);
    const standardDeviation = this.calculateStandardDeviation(recentPrices, sma);
    
    const upperBand = sma + (standardDeviation * deviation);
    const lowerBand = sma - (standardDeviation * deviation);
    
    return {
      upper: upperBand,
      middle: sma,
      lower: lowerBand,
      bandwidth: (upperBand - lowerBand) / sma * 100,
      percentB: (prices[prices.length - 1] - lowerBand) / (upperBand - lowerBand)
    };
  }

  static calculateSMA(prices) {
    const sum = prices.reduce((acc, price) => acc + price, 0);
    return sum / prices.length;
  }

  static calculateStandardDeviation(prices, mean) {
    const squaredDifferences = prices.map(price => Math.pow(price - mean, 2));
    const avgSquaredDiff = squaredDifferences.reduce((acc, diff) => acc + diff, 0) / prices.length;
    return Math.sqrt(avgSquaredDiff);
  }

  static getSignal(currentPrice, bands) {
    if (!bands) return 'NEUTRAL';

    const { upper, lower, percentB } = bands;

    if (currentPrice <= lower && percentB <= 0.1) {
      return 'BUY';
    } else if (currentPrice >= upper && percentB >= 0.9) {
      return 'SELL';
    }

    return 'NEUTRAL';
  }
}

module.exports = BollingerBands;