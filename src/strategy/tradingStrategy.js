const BollingerBands = require('../indicators/bollingerBands');
const RSI = require('../indicators/rsi');
const EMA = require('../indicators/ema');
const MACD = require('../indicators/macd');
const ATR = require('../indicators/atr');
const Volume = require('../indicators/volume');
const HiLo = require('../indicators/hilo');
const StrategyManager = require('./strategyManager');
const config = require('../config/config');
const logger = require('../utils/logger');

class Stochastic {
  static calculate(highs, lows, closes, kPeriod = 14, dPeriod = 3) {
    if (closes.length < kPeriod) return null;
    
    const recentHighs = highs.slice(-kPeriod);
    const recentLows = lows.slice(-kPeriod);
    const currentClose = closes[closes.length - 1];
    
    const highestHigh = Math.max(...recentHighs);
    const lowestLow = Math.min(...recentLows);
    
    if (highestHigh === lowestLow) return null;
    
    const k = ((currentClose - lowestLow) / (highestHigh - lowestLow)) * 100;
    
    return {
      k: k,
      oversold: k < 20,
      overbought: k > 80
    };
  }
}

class TradingStrategy {
  constructor() {
    this.name = 'Integrated_Odin_Strategies';
    this.strategyManager = new StrategyManager();
    
    this.positions = new Map();
    this.priceHistory = [];
    this.volumeHistory = [];
    this.rsiHistory = [];
    this.macdHistory = [];
    this.stochasticHistory = [];
    this.hiloHistory = [];
    this.lastSignalTime = 0;
    this.minTimeBetweenSignals = config.strategy.minTimeBetweenTrades;
    
    this.performanceTracker = {
      trades: [],
      wins: 0,
      losses: 0,
      totalPnL: 0
    };
  }

  addPriceData(price, volume = null) {
    this.priceHistory.push(price);
    
    if (volume !== null) {
      this.volumeHistory.push(volume);
    }
    
    if (this.priceHistory.length > 200) {
      this.priceHistory = this.priceHistory.slice(-200);
    }
    
    if (this.volumeHistory.length > 100) {
      this.volumeHistory = this.volumeHistory.slice(-100);
    }

    const rsi = RSI.calculate(this.priceHistory, config.strategy.rsiPeriod);
    if (rsi !== null) {
      this.rsiHistory.push(rsi);
      if (this.rsiHistory.length > 50) {
        this.rsiHistory = this.rsiHistory.slice(-50);
      }
    }

    const macd = MACD.calculate(this.priceHistory, config.strategy.macdFast, config.strategy.macdSlow, config.strategy.macdSignal);
    if (macd !== null) {
      this.macdHistory.push(macd);
      if (this.macdHistory.length > 50) {
        this.macdHistory = this.macdHistory.slice(-50);
      }
    }

    const stochastic = Stochastic.calculate(this.priceHistory, this.priceHistory, this.priceHistory, 14, 3);
    if (stochastic !== null) {
      this.stochasticHistory.push(stochastic);
      if (this.stochasticHistory.length > 50) {
        this.stochasticHistory = this.stochasticHistory.slice(-50);
      }
    }

    // Calcular Hi-LO (usando preços de fechamento como aproximação) - 25 períodos 1h
    const hilo = HiLo.calculateFromCloses(this.priceHistory, 25, 0.5);
    if (hilo !== null) {
      this.hiloHistory.push(hilo);
      if (this.hiloHistory.length > 50) {
        this.hiloHistory = this.hiloHistory.slice(-50);
      }
    }
  }

  async initialize() {
    try {
      await this.strategyManager.loadStrategies();
      const activeStrategy = this.strategyManager.getActiveStrategy();
      
      if (activeStrategy) {
        logger.info(`Initialized with active strategy: ${activeStrategy.name}`);
        logger.info(`Strategy details: Score ${activeStrategy.score}, Win Rate ${activeStrategy.parameters?.win_rate}%`);
      } else {
        logger.warn('No active strategy loaded');
      }
      
      return true;
    } catch (error) {
      logger.error('Error initializing strategy manager:', error);
      return false;
    }
  }

  analyze() {
    const minDataRequired = Math.max(
      config.strategy.bbPeriod,
      config.strategy.rsiPeriod + 1,
      config.strategy.ema200
    );
    
    if (this.priceHistory.length < minDataRequired) {
      return { signal: 'WAIT', reason: 'Insufficient data' };
    }

    const analysis = this.calculateIndicators();
    
    if (!analysis) {
      return { signal: 'WAIT', reason: 'Indicator calculation failed' };
    }

    if (Date.now() - this.lastSignalTime < this.minTimeBetweenSignals) {
      analysis.signal = 'WAIT';
      analysis.reason = 'Too soon since last signal';
      return analysis;
    }

    // Usar estratégia ativa do StrategyManager
    const signal = this.determineSignalWithActiveStrategy(analysis);
    analysis.signal = signal.signal;
    analysis.reason = signal.reason;
    analysis.strength = signal.strength;
    analysis.activeStrategy = signal.activeStrategy;

    if (analysis.signal !== 'NEUTRAL' && analysis.signal !== 'WAIT') {
      this.lastSignalTime = Date.now();
    }

    return analysis;
  }

  calculateIndicators() {
    const currentPrice = this.priceHistory[this.priceHistory.length - 1];
    
    const bollingerBands = BollingerBands.calculate(
      this.priceHistory, 
      config.strategy.bbPeriod, 
      config.strategy.bbDeviation
    );

    const currentRSI = this.rsiHistory[this.rsiHistory.length - 1];
    const currentStochastic = this.stochasticHistory[this.stochasticHistory.length - 1];
    const currentHiLo = this.hiloHistory.length > 0 ? this.hiloHistory[this.hiloHistory.length - 1] : null;
    
    const ema21 = EMA.calculate(this.priceHistory, config.strategy.emaFast);
    const ema50 = EMA.calculate(this.priceHistory, config.strategy.emaSlow);
    const ema200 = EMA.calculate(this.priceHistory, config.strategy.ema200);
    
    const currentMACD = this.macdHistory.length > 0 ? this.macdHistory[this.macdHistory.length - 1] : null;
    
    const atr = ATR.calculateFromPrices(this.priceHistory, config.strategy.atrPeriod);
    
    const volumeAnalysis = this.volumeHistory.length >= config.strategy.volumeMA ? 
      Volume.getVolumeAnalysis(this.volumeHistory, this.priceHistory, config.strategy.volumeMA) : null;

    // Para estratégias que usam Hi-LO (como a estratégia Solana), não exigir outros indicadores
    const activeStrategy = this.strategyManager.getActiveStrategy();
    if (activeStrategy && activeStrategy.name === 'solana_hilo_25_1h') {
      // Apenas verificar se Hi-LO está disponível
      if (!currentHiLo) {
        return null;
      }
    } else {
      // Para outras estratégias, manter verificações originais
      if (!bollingerBands || currentRSI === null || !currentStochastic) {
        return null;
      }
    }

    return {
      currentPrice,
      bollingerBands,
      rsi: currentRSI,
      stochastic: currentStochastic,
      hilo: currentHiLo,
      ema21,
      ema50,
      ema200,
      macd: currentMACD,
      atr,
      volumeAnalysis,
      signal: 'NEUTRAL',
      reason: '',
      strength: 0
    };
  }

  calculateConfluenceScore(analysis) {
    const scores = {
      buy: 0,
      sell: 0
    };

    if (analysis.rsi < 30.0) {
      scores.buy += 3;
    } else if (analysis.rsi > 70.0) {
      scores.sell += 3;
    }

    const priceToLower = Math.abs(analysis.currentPrice - analysis.bollingerBands.lower) / analysis.bollingerBands.lower;
    const priceToUpper = Math.abs(analysis.currentPrice - analysis.bollingerBands.upper) / analysis.bollingerBands.upper;
    
    if (priceToLower < 0.005) {
      scores.buy += 2;
    } else if (priceToUpper < 0.005) {
      scores.sell += 2;
    }

    if (analysis.stochastic && analysis.stochastic.oversold) {
      scores.buy += 2;
    } else if (analysis.stochastic && analysis.stochastic.overbought) {
      scores.sell += 2;
    }

    return scores;
  }

  determineSignalWithActiveStrategy(analysis) {
    const activeStrategy = this.strategyManager.getActiveStrategy();
    
    if (!activeStrategy) {
      return this.determineSignalFallback(analysis);
    }

    // Verificar condições de entrada da estratégia ativa
    const entryCheck = this.strategyManager.checkEntryConditions(analysis);
    const exitCheck = this.strategyManager.checkExitConditions(analysis);

    if (entryCheck.met) {
      const strength = entryCheck.confidence * 3;
      return {
        signal: entryCheck.confidence > 0.8 ? 'STRONG_BUY' : 'BUY',
        reason: `${activeStrategy.name} entry conditions met (Confidence: ${(entryCheck.confidence * 100).toFixed(1)}%)`,
        strength,
        activeStrategy: activeStrategy.name,
        conditions: entryCheck.conditions
      };
    }

    if (exitCheck.met) {
      const strength = 2;
      return {
        signal: 'SELL',
        reason: `${activeStrategy.name} exit conditions met`,
        strength,
        activeStrategy: activeStrategy.name,
        conditions: exitCheck.conditions
      };
    }

    return {
      signal: 'NEUTRAL',
      reason: `${activeStrategy.name} conditions not met`,
      strength: 0,
      activeStrategy: activeStrategy.name
    };
  }

  determineSignalFallback(analysis) {
    // Fallback para lógica original se não houver estratégia ativa
    const scores = this.calculateConfluenceScore(analysis);
    const minScore = 4;
    
    if (scores.buy >= minScore && scores.buy > scores.sell) {
      const strength = Math.min(scores.buy / 2, 3);
      return {
        signal: scores.buy >= 6 ? 'STRONG_BUY' : 'BUY',
        reason: `Fallback strategy conditions met - Buy: ${scores.buy}`,
        strength,
        activeStrategy: 'fallback'
      };
    } else if (scores.sell >= minScore && scores.sell > scores.buy) {
      const strength = Math.min(scores.sell / 2, 3);
      return {
        signal: scores.sell >= 6 ? 'STRONG_SELL' : 'SELL',
        reason: `Fallback strategy conditions met - Sell: ${scores.sell}`,
        strength,
        activeStrategy: 'fallback'
      };
    }

    return {
      signal: 'NEUTRAL',
      reason: `No strategy conditions met - Buy: ${scores.buy}, Sell: ${scores.sell}`,
      strength: 0,
      activeStrategy: 'fallback'
    };
  }


  // Manter métodos legacy para compatibilidade
  checkEntryConditions(analysis) {
    return this.strategyManager.checkEntryConditions(analysis);
  }

  checkExitConditions(analysis) {
    return this.strategyManager.checkExitConditions(analysis);
  }

  // Métodos para gerenciar performance das estratégias
  recordTradeResult(trade) {
    this.performanceTracker.trades.push({
      ...trade,
      timestamp: Date.now(),
      strategy: this.strategyManager.getActiveStrategy()?.name
    });

    if (trade.pnl > 0) {
      this.performanceTracker.wins++;
    } else {
      this.performanceTracker.losses++;
    }

    this.performanceTracker.totalPnL += trade.pnl;

    // Avaliar performance e considerar mudança de estratégia
    const totalTrades = this.performanceTracker.wins + this.performanceTracker.losses;
    if (totalTrades >= 10) { // Avaliar a cada 10 trades
      const winRate = (this.performanceTracker.wins / totalTrades) * 100;
      this.strategyManager.evaluateStrategyPerformance({ winRate });
    }
  }

  getStrategyStats() {
    const totalTrades = this.performanceTracker.wins + this.performanceTracker.losses;
    const winRate = totalTrades > 0 ? (this.performanceTracker.wins / totalTrades) * 100 : 0;

    return {
      activeStrategy: this.strategyManager.getActiveStrategy(),
      allStrategies: this.strategyManager.getStrategiesStats(),
      performance: {
        totalTrades,
        wins: this.performanceTracker.wins,
        losses: this.performanceTracker.losses,
        winRate: winRate.toFixed(2),
        totalPnL: this.performanceTracker.totalPnL.toFixed(2)
      }
    };
  }

  // Método para trocar estratégia manualmente
  switchStrategy(strategyName) {
    return this.strategyManager.setActiveStrategy(strategyName);
  }

  // Método para recarregar estratégias
  async reloadStrategies() {
    return await this.strategyManager.loadStrategies();
  }

  async shouldEnterTrade(analysis, accountInfo, currentPositions, binanceService) {
    if (analysis.signal === 'NEUTRAL' || analysis.signal === 'WAIT') {
      return false;
    }

    const activeStrategy = this.strategyManager.getActiveStrategy();
    if (activeStrategy) {
      logger.info(`Evaluating trade with strategy: ${activeStrategy.name} (Score: ${activeStrategy.score})`);
    }

    const usdtBalance = await binanceService.getUsdtBalance();
    
    // Para compras: precisa ter USDT suficiente
    if ((analysis.signal === 'BUY' || analysis.signal === 'STRONG_BUY')) {
      if (usdtBalance < 5.10) {
        logger.info(`Insufficient USDT balance for BUY: $${usdtBalance.toFixed(2)} - need at least $5.10`);
        return false;
      }
      
      // Verificar se já tem posição long ativa
      const longPosition = currentPositions.find(pos => 
        pos.symbol === config.trading.symbol && parseFloat(pos.positionAmt) > 0
      );
      if (longPosition) {
        logger.info('Already have LONG position - skipping BUY signal');
        return false;
      }
    }

    // Para vendas: precisa ter posição para vender
    if ((analysis.signal === 'SELL' || analysis.signal === 'STRONG_SELL')) {
      const longPosition = currentPositions.find(pos => 
        pos.symbol === config.trading.symbol && parseFloat(pos.positionAmt) > 0
      );
      
      if (!longPosition || parseFloat(longPosition.positionAmt) === 0) {
        logger.info('No LONG position to sell - skipping SELL signal');
        return false;
      }
    }

    return true;
  }

  shouldExitTrade(analysis, position) {
    const currentPrice = analysis.currentPrice;
    const entryPrice = parseFloat(position.entryPrice);
    const positionAmount = parseFloat(position.positionAmt);
    
    // Calcular P&L baseado no sinal da posição (positionAmt)
    let pnlPercent = 0;
    if (positionAmount > 0) {
      // Posição LONG: lucro quando preço atual > preço entrada
      pnlPercent = ((currentPrice - entryPrice) / entryPrice) * 100;
    } else if (positionAmount < 0) {
      // Posição SHORT: lucro quando preço atual < preço entrada
      pnlPercent = ((entryPrice - currentPrice) / entryPrice) * 100;
    }

    const activeStrategy = this.strategyManager.getActiveStrategy();
    let stopLossPercent = config.trading.stopLossPercent;
    let takeProfitPercent = config.trading.takeProfitPercent;

    // Usar configurações da estratégia ativa se disponível
    if (activeStrategy && activeStrategy.parameters) {
      stopLossPercent = activeStrategy.parameters.stop_loss || stopLossPercent;
      takeProfitPercent = activeStrategy.parameters.take_profit || takeProfitPercent;
    }

    // Stop loss e take profit fixos
    if (pnlPercent <= -stopLossPercent) {
      return { exit: true, reason: `Stop loss hit (${activeStrategy?.name || 'default'})`, pnl: pnlPercent };
    }

    if (pnlPercent >= takeProfitPercent) {
      return { exit: true, reason: `Take profit hit (${activeStrategy?.name || 'default'})`, pnl: pnlPercent };
    }

    // Verificar condições de saída da estratégia ativa
    const exitCheck = this.strategyManager.checkExitConditions(analysis, position);
    if (exitCheck.met) {
      return { exit: true, reason: `${activeStrategy?.name || 'strategy'} exit conditions met`, pnl: pnlPercent };
    }

    // ATR-based stop loss (fallback)
    if (analysis.atr) {
      const positionSide = positionAmount > 0 ? 'LONG' : 'SHORT';
      const atrStopLoss = ATR.getStopLossPrice(entryPrice, analysis.atr, config.strategy.atrMultiplier, positionSide);
      if (atrStopLoss) {
        const atrStopPercent = Math.abs((atrStopLoss - entryPrice) / entryPrice) * 100;
        if (pnlPercent <= -atrStopPercent) {
          return { exit: true, reason: 'ATR-based stop loss hit', pnl: pnlPercent };
        }
      }
    }

    return { exit: false, pnl: pnlPercent, stopLoss: stopLossPercent, takeProfit: takeProfitPercent };
  }

  async calculateRequiredMargin(price, strength = 1, binanceService) {
    try {
      const quantity = await this.calculateNotionalQuantity(price, strength, binanceService);
      const notionalValue = quantity * price;
      return notionalValue * 0.1; // Margem de 10% para futuros
    } catch (error) {
      logger.error('Error calculating required margin:', error);
      return 5 * 0.1; // Fallback para valor mínimo
    }
  }

  async calculateTotalQuantity(price, signal, binanceService, currentPositions) {
    try {
      if (signal === 'BUY' || signal === 'STRONG_BUY') {
        // Para compras: usar saldo USDT disponível
        const usdtBalance = await binanceService.getUsdtBalance();
        
        // Validar saldo mínimo
        const minBalance = 5.50; // Deixar uma margem maior
        if (usdtBalance < minBalance) {
          logger.warn(`USDT balance too low: $${usdtBalance.toFixed(2)} - minimum $${minBalance} required`);
          return 0;
        }
        
        // Usar 98% do saldo para deixar margem para fees
        const availableBalance = usdtBalance * 0.98;
        const rawQuantity = availableBalance / price;
        
        // Validar ordem mínima ($5)
        const validation = binanceService.validateOrder(config.trading.symbol, rawQuantity, price);
        
        if (!validation.valid) {
          if (validation.suggestedQty && validation.suggestedQty > 0) {
            logger.info(`Using suggested quantity: ${validation.suggestedQty} (${validation.reason})`);
            return validation.suggestedQty;
          } else {
            logger.warn(`Cannot create valid order: ${validation.reason}`);
            return 0;
          }
        }
        
        const formattedQuantity = validation.formattedQty;
        const finalNotional = formattedQuantity * price;
        
        logger.info(`BUY calculation: Balance $${usdtBalance.toFixed(2)} -> Qty ${formattedQuantity} -> Notional $${finalNotional.toFixed(2)}`);
        
        return formattedQuantity;
        
      } else if (signal === 'SELL' || signal === 'STRONG_SELL') {
        // Para vendas: vender TODA a posição existente
        const longPosition = currentPositions.find(pos => 
          pos.symbol === config.trading.symbol && parseFloat(pos.positionAmt) > 0
        );
        
        if (!longPosition || parseFloat(longPosition.positionAmt) === 0) {
          logger.info('No LONG position to sell');
          return 0;
        }
        
        const positionQuantity = Math.abs(parseFloat(longPosition.positionAmt));
        const formattedQuantity = binanceService.formatQuantity(config.trading.symbol, positionQuantity);
        
        // Para vendas, validar se atende o mínimo (exceto reduceOnly)
        const notionalValue = formattedQuantity * price;
        
        logger.info(`SELL calculation: Position ${formattedQuantity} ${config.trading.symbol} -> Notional $${notionalValue.toFixed(2)}`);
        
        return formattedQuantity;
      }
      
      return 0;
    } catch (error) {
      logger.error('Error calculating total quantity:', error);
      return 0;
    }
  }

  async calculateNotionalQuantity(price, strength = 1, binanceService, signal = 'BUY', currentPositions = []) {
    return await this.calculateTotalQuantity(price, signal, binanceService, currentPositions);
  }

  async getPositionSize(analysis, binanceService, currentPositions = []) {
    return await this.calculateTotalQuantity(analysis.currentPrice, analysis.signal, binanceService, currentPositions);
  }
}

module.exports = TradingStrategy;