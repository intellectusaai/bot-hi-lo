const EMA = require('./ema');

class MACD {
  static calculate(prices, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
    if (prices.length < slowPeriod) {
      return null;
    }

    const fastEMA = EMA.calculateSeries(prices, fastPeriod);
    const slowEMA = EMA.calculateSeries(prices, slowPeriod);

    if (fastEMA.length === 0 || slowEMA.length === 0) {
      return null;
    }

    const macdLine = [];
    const minLength = Math.min(fastEMA.length, slowEMA.length);

    for (let i = 0; i < minLength; i++) {
      macdLine.push(fastEMA[i] - slowEMA[i]);
    }

    if (macdLine.length < signalPeriod) {
      return null;
    }

    const signalLine = EMA.calculateSeries(macdLine, signalPeriod);
    const histogram = [];

    const signalLength = signalLine.length;
    for (let i = 0; i < signalLength; i++) {
      const macdIndex = macdLine.length - signalLength + i;
      histogram.push(macdLine[macdIndex] - signalLine[i]);
    }

    const currentIndex = macdLine.length - 1;
    const signalIndex = signalLine.length - 1;
    const histogramIndex = histogram.length - 1;

    return {
      macd: macdLine[currentIndex],
      signal: signalLine[signalIndex],
      histogram: histogram[histogramIndex],
      macdSeries: macdLine,
      signalSeries: signalLine,
      histogramSeries: histogram
    };
  }

  static getSignal(macdData) {
    if (!macdData) return 'NEUTRAL';

    const { macd, signal, histogram } = macdData;

    if (macd > signal && histogram > 0) {
      return 'BULLISH';
    } else if (macd < signal && histogram < 0) {
      return 'BEARISH';
    }

    return 'NEUTRAL';
  }

  static getCrossover(macdData, previousMacdData) {
    if (!macdData || !previousMacdData) return 'NONE';

    const currentMacd = macdData.macd;
    const currentSignal = macdData.signal;
    const prevMacd = previousMacdData.macd;
    const prevSignal = previousMacdData.signal;

    if (prevMacd <= prevSignal && currentMacd > currentSignal) {
      return 'BULLISH_CROSSOVER';
    } else if (prevMacd >= prevSignal && currentMacd < currentSignal) {
      return 'BEARISH_CROSSOVER';
    }

    return 'NONE';
  }

  static getDivergence(prices, macdValues, lookback = 10) {
    if (prices.length < lookback || macdValues.length < lookback) {
      return { bullish: false, bearish: false };
    }

    const recentPrices = prices.slice(-lookback);
    const recentMACD = macdValues.slice(-lookback);

    const pricesTrend = this.getTrend(recentPrices);
    const macdTrend = this.getTrend(recentMACD);

    return {
      bullish: pricesTrend === 'DOWN' && macdTrend === 'UP',
      bearish: pricesTrend === 'UP' && macdTrend === 'DOWN'
    };
  }

  static getTrend(values) {
    const first = values[0];
    const last = values[values.length - 1];
    
    if (last > first * 1.01) return 'UP';
    if (last < first * 0.99) return 'DOWN';
    return 'NEUTRAL';
  }
}

module.exports = MACD;