class Volume {
  static calculateVolumeMA(volumes, period = 20) {
    if (volumes.length < period) {
      return null;
    }

    const recentVolumes = volumes.slice(-period);
    const sum = recentVolumes.reduce((acc, vol) => acc + vol, 0);
    return sum / period;
  }

  static calculateVWAP(priceData) {
    if (!priceData || priceData.length === 0) {
      return null;
    }

    let totalVolume = 0;
    let totalVolumePrice = 0;

    for (const data of priceData) {
      const typicalPrice = (data.high + data.low + data.close) / 3;
      totalVolumePrice += typicalPrice * data.volume;
      totalVolume += data.volume;
    }

    if (totalVolume === 0) return null;

    return totalVolumePrice / totalVolume;
  }

  static getVolumeSignal(currentVolume, volumeMA, threshold = 1.2) {
    if (!currentVolume || !volumeMA) {
      return 'NORMAL';
    }

    const volumeRatio = currentVolume / volumeMA;

    if (volumeRatio >= threshold * 2) {
      return 'VERY_HIGH';
    } else if (volumeRatio >= threshold) {
      return 'HIGH';
    } else if (volumeRatio <= 0.5) {
      return 'LOW';
    }

    return 'NORMAL';
  }

  static isVolumeConfirmed(currentVolume, volumeMA, threshold = 1.2) {
    if (!currentVolume || !volumeMA) {
      return false;
    }

    return currentVolume >= volumeMA * threshold;
  }

  static getVolumeAnalysis(volumes, prices, period = 20) {
    if (volumes.length < period || prices.length < period) {
      return null;
    }

    const volumeMA = this.calculateVolumeMA(volumes, period);
    const currentVolume = volumes[volumes.length - 1];
    const volumeSignal = this.getVolumeSignal(currentVolume, volumeMA);
    const isConfirmed = this.isVolumeConfirmed(currentVolume, volumeMA);

    const recentVolumes = volumes.slice(-5);
    const recentPrices = prices.slice(-5);
    
    const volumeTrend = this.getVolumeTrend(recentVolumes);
    const priceTrend = this.getPriceTrend(recentPrices);

    return {
      currentVolume,
      volumeMA,
      volumeSignal,
      isConfirmed,
      volumeTrend,
      priceTrend,
      priceVolumeAlignment: this.checkPriceVolumeAlignment(priceTrend, volumeTrend)
    };
  }

  static getVolumeTrend(volumes) {
    if (volumes.length < 3) return 'NEUTRAL';

    const recent = volumes.slice(-3);
    const increasing = recent[2] > recent[1] && recent[1] > recent[0];
    const decreasing = recent[2] < recent[1] && recent[1] < recent[0];

    if (increasing) return 'INCREASING';
    if (decreasing) return 'DECREASING';
    return 'NEUTRAL';
  }

  static getPriceTrend(prices) {
    if (prices.length < 2) return 'NEUTRAL';

    const first = prices[0];
    const last = prices[prices.length - 1];

    if (last > first * 1.005) return 'UP';
    if (last < first * 0.995) return 'DOWN';
    return 'NEUTRAL';
  }

  static checkPriceVolumeAlignment(priceTrend, volumeTrend) {
    if (priceTrend === 'UP' && volumeTrend === 'INCREASING') {
      return 'BULLISH_CONFIRMATION';
    } else if (priceTrend === 'DOWN' && volumeTrend === 'INCREASING') {
      return 'BEARISH_CONFIRMATION';
    } else if (priceTrend === 'UP' && volumeTrend === 'DECREASING') {
      return 'WEAK_BULLISH';
    } else if (priceTrend === 'DOWN' && volumeTrend === 'DECREASING') {
      return 'WEAK_BEARISH';
    }

    return 'NEUTRAL';
  }

  static getVolumeScore(volumeAnalysis) {
    if (!volumeAnalysis) return 0;

    let score = 0;

    switch (volumeAnalysis.volumeSignal) {
      case 'VERY_HIGH':
        score += 2;
        break;
      case 'HIGH':
        score += 1;
        break;
      case 'LOW':
        score -= 1;
        break;
    }

    switch (volumeAnalysis.priceVolumeAlignment) {
      case 'BULLISH_CONFIRMATION':
      case 'BEARISH_CONFIRMATION':
        score += 1;
        break;
      case 'WEAK_BULLISH':
      case 'WEAK_BEARISH':
        score -= 0.5;
        break;
    }

    return score;
  }
}

module.exports = Volume;