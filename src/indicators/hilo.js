class HiLo {
  /**
   * Calcula o indicador Hi-LO
   * @param {Array} highs - Array de preços máximos
   * @param {Array} lows - Array de preços mínimos 
   * @param {Array} closes - Array de preços de fechamento
   * @param {number} period - Período para cálculo (default: 14)
   * @param {number} multiplier - Multiplicador para identificar breakouts (default: 0.5)
   * @returns {Object|null} Objeto com dados do Hi-LO ou null se dados insuficientes
   */
  static calculate(highs, lows, closes, period = 14, multiplier = 0.5) {
    if (!highs || !lows || !closes) {
      return null;
    }
    
    if (highs.length < period || lows.length < period || closes.length < period) {
      return null;
    }

    try {
      // Calcular Hi-LO para os últimos dois períodos para comparação
      const dataLength = Math.min(highs.length, lows.length, closes.length);
      
      if (dataLength < period + 1) {
        return null; // Precisamos de pelo menos período + 1 para calcular atual e anterior
      }

      // Calcular Hi-LO atual (últimos 'period' valores)
      const currentPeriodHighs = highs.slice(-period);
      const currentPeriodLows = lows.slice(-period);
      const currentClose = closes[closes.length - 1];

      const currentMaxHigh = Math.max(...currentPeriodHighs);
      const currentMinLow = Math.min(...currentPeriodLows);

      let currentHilo;
      if (currentMaxHigh === currentMinLow) {
        currentHilo = currentClose;
      } else {
        if (currentClose > currentMaxHigh - (currentMaxHigh - currentMinLow) * multiplier) {
          currentHilo = currentMaxHigh;
        } else {
          currentHilo = currentMinLow;
        }
      }

      // Calcular Hi-LO anterior (período anterior)
      const previousPeriodHighs = highs.slice(-(period + 1), -1);
      const previousPeriodLows = lows.slice(-(period + 1), -1);
      const previousClose = closes[closes.length - 2];

      const previousMaxHigh = Math.max(...previousPeriodHighs);
      const previousMinLow = Math.min(...previousPeriodLows);

      let previousHilo;
      if (previousMaxHigh === previousMinLow) {
        previousHilo = previousClose;
      } else {
        if (previousClose > previousMaxHigh - (previousMaxHigh - previousMinLow) * multiplier) {
          previousHilo = previousMaxHigh;
        } else {
          previousHilo = previousMinLow;
        }
      }

      // Determinar tendência
      let trend = 'NEUTRAL';
      if (currentHilo > previousHilo) {
        trend = 'UP';
      } else if (currentHilo < previousHilo) {
        trend = 'DOWN';
      }

      return {
        value: currentHilo,
        previousValue: previousHilo,
        trend: trend,
        aboveHilo: currentClose > currentHilo,
        belowHilo: currentClose < currentHilo,
        pricePosition: currentClose > currentHilo ? 'ABOVE' : 'BELOW',
        momentum: currentHilo - previousHilo,
        momentumPercent: previousHilo !== 0 ? ((currentHilo - previousHilo) / previousHilo) * 100 : 0
      };

    } catch (error) {
      console.error('Error calculating Hi-LO:', error);
      return null;
    }
  }

  /**
   * Calcula Hi-LO apenas com preços de fechamento (fallback)
   * @param {Array} closes - Array de preços de fechamento
   * @param {number} period - Período para cálculo
   * @param {number} multiplier - Multiplicador
   * @returns {Object|null} Objeto com dados do Hi-LO
   */
  static calculateFromCloses(closes, period = 14, multiplier = 0.5) {
    // Usar closes como aproximação para highs e lows
    return this.calculate(closes, closes, closes, period, multiplier);
  }

  /**
   * Verifica se o Hi-LO indica entrada LONG
   * @param {Object} hiloData - Dados do Hi-LO
   * @returns {boolean} True se condições de LONG são atendidas
   */
  static isLongEntry(hiloData) {
    if (!hiloData) return false;
    
    return (
      hiloData.trend === 'UP' &&
      hiloData.aboveHilo &&
      hiloData.momentum > 0
    );
  }

  /**
   * Verifica se o Hi-LO indica entrada SHORT
   * @param {Object} hiloData - Dados do Hi-LO
   * @returns {boolean} True se condições de SHORT são atendidas
   */
  static isShortEntry(hiloData) {
    if (!hiloData) return false;
    
    return (
      hiloData.trend === 'DOWN' &&
      hiloData.belowHilo &&
      hiloData.momentum < 0
    );
  }

  /**
   * Verifica se há reversão de tendência
   * @param {Object} currentHilo - Dados atuais do Hi-LO
   * @param {Object} previousHilo - Dados anteriores do Hi-LO
   * @returns {boolean} True se há reversão
   */
  static isTrendReversal(currentHilo, previousHilo) {
    if (!currentHilo || !previousHilo) return false;
    
    return currentHilo.trend !== previousHilo.trend;
  }

  /**
   * Calcula força do sinal Hi-LO (0-100)
   * @param {Object} hiloData - Dados do Hi-LO
   * @returns {number} Força do sinal entre 0 e 100
   */
  static getSignalStrength(hiloData) {
    if (!hiloData) return 0;
    
    let strength = 0;
    
    // Tendência definida
    if (hiloData.trend !== 'NEUTRAL') {
      strength += 30;
    }
    
    // Posição do preço em relação ao Hi-LO
    if (hiloData.aboveHilo && hiloData.trend === 'UP') {
      strength += 40;
    } else if (hiloData.belowHilo && hiloData.trend === 'DOWN') {
      strength += 40;
    }
    
    // Momentum
    const momentumStrength = Math.min(Math.abs(hiloData.momentumPercent) * 10, 30);
    strength += momentumStrength;
    
    return Math.min(strength, 100);
  }
}

module.exports = HiLo;