const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');

class StrategyManager {
  constructor() {
    this.strategies = [];
    this.activeStrategy = null;
    this.strategiesPath = path.join(process.cwd(), 'integradas');
  }

  async loadStrategies() {
    try {
      logger.info('Loading integrated strategies...');
      
      const files = await fs.readdir(this.strategiesPath);
      const jsonFiles = files.filter(file => file.endsWith('.json'));
      
      this.strategies = [];
      
      for (const file of jsonFiles) {
        const filePath = path.join(this.strategiesPath, file);
        const strategyData = JSON.parse(await fs.readFile(filePath, 'utf8'));
        
        // Validar estrutura da estratégia
        if (this.validateStrategy(strategyData)) {
          this.strategies.push({
            ...strategyData,
            filePath,
            isActive: false
          });
          logger.info(`Loaded strategy: ${strategyData.name} (Score: ${strategyData.score || 'N/A'})`);
        } else {
          logger.warn(`Invalid strategy format: ${file}`);
        }
      }
      
      // Ordenar por score (maior primeiro)
      this.strategies.sort((a, b) => (b.score || 0) - (a.score || 0));
      
      // Selecionar a estratégia com maior score como ativa
      if (this.strategies.length > 0) {
        this.setActiveStrategy(this.strategies[0].name);
      }
      
      logger.info(`Loaded ${this.strategies.length} strategies. Active: ${this.activeStrategy?.name || 'None'}`);
      
      return this.strategies;
    } catch (error) {
      logger.error('Error loading strategies:', error);
      return [];
    }
  }

  validateStrategy(strategy) {
    const requiredFields = ['name', 'regime', 'indicators', 'entry_conditions', 'exit_conditions'];
    return requiredFields.every(field => strategy.hasOwnProperty(field));
  }

  setActiveStrategy(strategyName) {
    const strategy = this.strategies.find(s => s.name === strategyName);
    if (strategy) {
      // Desativar estratégia atual
      if (this.activeStrategy) {
        this.activeStrategy.isActive = false;
      }
      
      // Ativar nova estratégia
      strategy.isActive = true;
      this.activeStrategy = strategy;
      
      logger.info(`Active strategy changed to: ${strategyName}`);
      return true;
    }
    
    logger.warn(`Strategy not found: ${strategyName}`);
    return false;
  }

  getActiveStrategy() {
    return this.activeStrategy;
  }

  getAllStrategies() {
    return this.strategies;
  }

  getStrategyByName(name) {
    return this.strategies.find(s => s.name === name);
  }

  // Selecionar melhor estratégia baseada em condições de mercado
  selectBestStrategy(marketConditions = {}) {
    if (this.strategies.length === 0) {
      return null;
    }

    // Por enquanto, usar a estratégia com maior score
    // Futuramente pode incluir lógica baseada em regime de mercado
    const bestStrategy = this.strategies.reduce((best, current) => {
      const bestScore = (best.score || 0) * (best.parameters?.confidence || 0.5);
      const currentScore = (current.score || 0) * (current.parameters?.confidence || 0.5);
      
      return currentScore > bestScore ? current : best;
    });

    if (bestStrategy && bestStrategy !== this.activeStrategy) {
      this.setActiveStrategy(bestStrategy.name);
    }

    return bestStrategy;
  }

  // Avaliar se deve trocar de estratégia baseado em performance
  evaluateStrategyPerformance(performanceData) {
    if (!this.activeStrategy || !performanceData) {
      return false;
    }

    const strategy = this.activeStrategy;
    const expectedWinRate = strategy.parameters?.win_rate || 50;
    const actualWinRate = performanceData.winRate || 0;

    // Se performance está muito abaixo do esperado, considerar trocar
    if (actualWinRate < expectedWinRate * 0.7) {
      logger.warn(`Strategy ${strategy.name} underperforming. Expected: ${expectedWinRate}%, Actual: ${actualWinRate}%`);
      
      // Trocar para próxima melhor estratégia
      const nextBest = this.strategies.find(s => s !== strategy && s.score > strategy.score * 0.9);
      if (nextBest) {
        this.setActiveStrategy(nextBest.name);
        return true;
      }
    }

    return false;
  }

  // Obter configurações de entrada da estratégia ativa
  getEntryConditions() {
    if (!this.activeStrategy) return null;

    return {
      strategy: this.activeStrategy.name,
      regime: this.activeStrategy.regime,
      indicators: this.activeStrategy.indicators,
      conditions: this.activeStrategy.entry_conditions,
      parameters: this.activeStrategy.parameters
    };
  }

  // Obter configurações de saída da estratégia ativa
  getExitConditions() {
    if (!this.activeStrategy) return null;

    return {
      strategy: this.activeStrategy.name,
      conditions: this.activeStrategy.exit_conditions,
      stopLoss: this.activeStrategy.parameters?.stop_loss,
      takeProfit: this.activeStrategy.parameters?.take_profit,
      positionSize: this.activeStrategy.parameters?.position_size
    };
  }

  // Verificar se condições de entrada são atendidas
  checkEntryConditions(marketData) {
    const entryConfig = this.getEntryConditions();
    if (!entryConfig) return { met: false, reason: 'No active strategy' };

    const { conditions, parameters } = entryConfig;
    const results = [];

    for (const condition of conditions) {
      const result = this.evaluateCondition(condition, marketData);
      results.push(result);
    }

    const allMet = results.every(r => r.met);
    
    return {
      met: allMet,
      strategy: entryConfig.strategy,
      conditions: results,
      confidence: parameters?.confidence || 0.5
    };
  }

  // Verificar se condições de saída são atendidas
  checkExitConditions(marketData, position) {
    const exitConfig = this.getExitConditions();
    if (!exitConfig) return { met: false, reason: 'No active strategy' };

    const { conditions } = exitConfig;
    const results = [];

    for (const condition of conditions) {
      const result = this.evaluateCondition(condition, marketData);
      results.push(result);
    }

    const anyMet = results.some(r => r.met);
    
    return {
      met: anyMet,
      strategy: exitConfig.strategy,
      conditions: results,
      stopLoss: exitConfig.stopLoss,
      takeProfit: exitConfig.takeProfit
    };
  }

  // Avaliar condição individual
  evaluateCondition(condition, marketData) {
    try {
      const conditionLower = condition.toLowerCase();
      
      // Hi-LO conditions
      if (conditionLower.includes('hilo trend up')) {
        if (marketData.hilo) {
          return {
            met: marketData.hilo.trend === 'UP',
            condition: condition,
            actual: marketData.hilo.trend,
            expected: 'UP'
          };
        }
      }

      if (conditionLower.includes('hilo trend down')) {
        if (marketData.hilo) {
          return {
            met: marketData.hilo.trend === 'DOWN',
            condition: condition,
            actual: marketData.hilo.trend,
            expected: 'DOWN'
          };
        }
      }

      if (conditionLower.includes('price above hilo')) {
        if (marketData.hilo) {
          return {
            met: marketData.hilo.aboveHilo,
            condition: condition,
            actual: marketData.hilo.pricePosition,
            expected: 'ABOVE'
          };
        }
      }

      if (conditionLower.includes('price below hilo')) {
        if (marketData.hilo) {
          return {
            met: marketData.hilo.belowHilo,
            condition: condition,
            actual: marketData.hilo.pricePosition,
            expected: 'BELOW'
          };
        }
      }

      if (conditionLower.includes('momentum confirmation')) {
        if (marketData.hilo) {
          return {
            met: Math.abs(marketData.hilo.momentum) > 0,
            condition: condition,
            actual: marketData.hilo.momentum,
            expected: '!= 0'
          };
        }
      }
      
      // RSI conditions
      if (conditionLower.includes('rsi <')) {
        const threshold = parseFloat(conditionLower.match(/rsi < ([\d.]+)/)?.[1]);
        if (threshold && marketData.rsi) {
          return {
            met: marketData.rsi < threshold,
            condition: condition,
            actual: marketData.rsi,
            expected: `< ${threshold}`
          };
        }
      }
      
      if (conditionLower.includes('rsi >')) {
        const threshold = parseFloat(conditionLower.match(/rsi > ([\d.]+)/)?.[1]);
        if (threshold && marketData.rsi) {
          return {
            met: marketData.rsi > threshold,
            condition: condition,
            actual: marketData.rsi,
            expected: `> ${threshold}`
          };
        }
      }

      // Bollinger Bands conditions
      if (conditionLower.includes('price near bollinger_lower')) {
        if (marketData.bollingerBands && marketData.currentPrice) {
          const distance = Math.abs(marketData.currentPrice - marketData.bollingerBands.lower);
          const threshold = marketData.bollingerBands.lower * 0.005; // 0.5% de tolerância
          return {
            met: distance <= threshold,
            condition: condition,
            actual: distance,
            expected: `<= ${threshold}`
          };
        }
      }

      if (conditionLower.includes('price near bollinger_upper')) {
        if (marketData.bollingerBands && marketData.currentPrice) {
          const distance = Math.abs(marketData.currentPrice - marketData.bollingerBands.upper);
          const threshold = marketData.bollingerBands.upper * 0.005; // 0.5% de tolerância
          return {
            met: distance <= threshold,
            condition: condition,
            actual: distance,
            expected: `<= ${threshold}`
          };
        }
      }

      // Stochastic conditions
      if (conditionLower.includes('stochastic oversold')) {
        if (marketData.stochastic) {
          return {
            met: marketData.stochastic.oversold,
            condition: condition,
            actual: marketData.stochastic.k,
            expected: '< 20'
          };
        }
      }

      if (conditionLower.includes('stochastic overbought')) {
        if (marketData.stochastic) {
          return {
            met: marketData.stochastic.overbought,
            condition: condition,
            actual: marketData.stochastic.k,
            expected: '> 80'
          };
        }
      }

      // Stop Loss / Take Profit conditions
      if (conditionLower.includes('stop loss')) {
        // Esta condição será avaliada pelo sistema de gerenciamento de risco
        return {
          met: false,
          condition: condition,
          actual: 'evaluated elsewhere',
          expected: 'risk management'
        };
      }

      if (conditionLower.includes('take profit')) {
        // Esta condição será avaliada pelo sistema de gerenciamento de risco
        return {
          met: false,
          condition: condition,
          actual: 'evaluated elsewhere',
          expected: 'risk management'
        };
      }

      // Condição não reconhecida
      return {
        met: false,
        condition: condition,
        actual: 'unknown',
        expected: 'unknown',
        error: 'Condition not implemented'
      };

    } catch (error) {
      logger.error(`Error evaluating condition "${condition}":`, error);
      return {
        met: false,
        condition: condition,
        error: error.message
      };
    }
  }

  // Obter estatísticas das estratégias
  getStrategiesStats() {
    return this.strategies.map(strategy => ({
      name: strategy.name,
      score: strategy.score,
      regime: strategy.regime,
      expectedReturn: strategy.parameters?.expected_return,
      winRate: strategy.parameters?.win_rate,
      confidence: strategy.parameters?.confidence,
      isActive: strategy.isActive,
      backtest: strategy.backtest_summary
    }));
  }
}

module.exports = StrategyManager;