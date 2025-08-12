const BinanceService = require('./services/binanceService');
const TelegramService = require('./services/telegramService');
const TradingStrategy = require('./strategy/tradingStrategy');
const RiskManager = require('./risk/riskManager');
const config = require('./config/config');
const logger = require('./utils/logger');

class OdinTradingBot {
  constructor() {
    this.binance = new BinanceService();
    this.telegram = new TelegramService();
    this.strategy = new TradingStrategy();
    this.riskManager = new RiskManager();
    
    this.isRunning = false;
    this.currentPositions = [];
    this.lastAccountInfo = null;
    this.analysisInterval = null;
    this.monitoringInterval = null;
    this.dailyReportInterval = null;
    this.periodicReportInterval = null;
    this.pnlUpdateInterval = null;
    this.lastPositionUpdateTime = 0;
  }

  async initialize() {
    try {
      logger.info('Initializing Odin Trading Bot...');

      // Initialize strategy system first
      const strategyInitialized = await this.strategy.initialize();
      if (!strategyInitialized) {
        logger.warn('Strategy system initialization failed, continuing with fallback');
      }

      const binanceConnected = await this.binance.initialize();
      const telegramConnected = await this.telegram.initialize();

      if (!binanceConnected) {
        throw new Error('Failed to connect to Binance API');
      }

      if (!telegramConnected) {
        logger.warn('Telegram not connected, continuing without notifications');
      }

      await this.telegram.sendStatusUpdate('INITIALIZING', 'Bot iniciando... Verificando posições existentes...');

      this.lastAccountInfo = await this.binance.getAccountInfo();
      this.riskManager.updateBalance(parseFloat(this.lastAccountInfo.totalWalletBalance));

      // Send strategy info
      const strategyStats = this.strategy.getStrategyStats();
      const activeStrategy = strategyStats.activeStrategy;
      if (activeStrategy) {
        await this.telegram.sendStatusUpdate('STRATEGY_LOADED', 
          `Active Strategy: ${activeStrategy.name}\nScore: ${activeStrategy.score}\nWin Rate: ${activeStrategy.parameters?.win_rate || 'N/A'}%`);
      }

      // Verificar posições abertas na inicialização
      await this.checkExistingPositions();

      logger.info('Bot initialized successfully');
      await this.telegram.sendStatusUpdate('ONLINE', 'Bot operacional');

      return true;
    } catch (error) {
      logger.error('Initialization failed:', error);
      await this.telegram.sendErrorAlert(error, 'Bot initialization');
      return false;
    }
  }

  async start() {
    if (this.isRunning) {
      logger.warn('Bot is already running');
      return;
    }

    const initialized = await this.initialize();
    if (!initialized) {
      return;
    }

    this.isRunning = true;
    logger.info('Starting Odin Trading Bot...');

    try {
      await this.loadHistoricalData();
      await this.startRealTimeDataStream();

      // Reduzir frequência já que agora usamos WebSocket em tempo real
      this.analysisInterval = setInterval(() => {
        this.analyzeMarket().catch(error => {
          logger.error('Analysis error:', error);
          this.telegram.sendErrorAlert(error, 'Market analysis');
        });
      }, 1000); // Análise a cada segundo para ser mais responsivo

      this.monitoringInterval = setInterval(() => {
        this.monitorPositions().catch(error => {
          logger.error('Monitoring error:', error);
          this.telegram.sendErrorAlert(error, 'Position monitoring');
        });
      }, 10000);

      this.dailyReportInterval = setInterval(() => {
        this.sendDailyReport().catch(error => {
          logger.error('Daily report error:', error);
        });
      }, 24 * 60 * 60 * 1000);

      // Relatório a cada 1 hora
      this.periodicReportInterval = setInterval(() => {
        this.sendPeriodicReport().catch(error => {
          logger.error('Periodic report error:', error);
        });
      }, 60 * 60 * 1000);

      // Update de P&L a cada 5 minutos (somente se houver posições abertas)
      this.pnlUpdateInterval = setInterval(() => {
        this.sendPnLUpdates().catch(error => {
          logger.error('P&L update error:', error);
        });
      }, 5 * 60 * 1000);

      process.on('SIGINT', () => {
        logger.info('Received SIGINT, shutting down gracefully...');
        this.stop();
      });

      process.on('SIGTERM', () => {
        logger.info('Received SIGTERM, shutting down gracefully...');
        this.stop();
      });

      logger.info('Bot is now running and analyzing the market...');

    } catch (error) {
      logger.error('Error starting bot:', error);
      await this.telegram.sendErrorAlert(error, 'Bot startup');
      this.stop();
    }
  }

  async loadHistoricalData() {
    try {
      logger.info('Loading historical data...');
      const klines = await this.binance.getKlines(config.trading.symbol, '1m', 100);
      
      for (const kline of klines) {
        this.strategy.addPriceData(kline.close);
      }

      logger.info(`Loaded ${klines.length} historical candles`);
    } catch (error) {
      logger.error('Error loading historical data:', error);
      throw error;
    }
  }

  async startRealTimeDataStream() {
    try {
      logger.info('Starting real-time WebSocket data stream...');
      
      // Callback para processar dados em tempo real
      const priceCallback = (data) => {
        if (data.symbol === config.trading.symbol) {
          if (data.close) {
            // Dados de kline (vela fechada)
            this.strategy.addPriceData(data.close);
            logger.debug(`New kline data: ${data.symbol} - Close: ${data.close}`);
          } else if (data.price) {
            // Dados de ticker (preço atual)
            this.strategy.addPriceData(data.price);
            logger.debug(`New ticker data: ${data.symbol} - Price: ${data.price}`);
          }
        }
      };

      // Iniciar stream de preços
      this.binance.startPriceStream(config.trading.symbol, priceCallback);
      
      logger.info('Real-time data stream started successfully');
    } catch (error) {
      logger.error('Error starting real-time data stream:', error);
      throw error;
    }
  }

  async analyzeMarket() {
    if (!this.isRunning) return;

    try {
      // Usar dados em tempo real do WebSocket em vez de fazer chamadas API
      const latestPrice = this.binance.getLatestPrice(config.trading.symbol);
      
      if (!latestPrice) {
        // Fallback para API REST se WebSocket não tiver dados ainda
        const klines = await this.binance.getKlines(config.trading.symbol, '1m', 1);
        this.strategy.addPriceData(klines[0].close);
      }
      
      const analysis = this.strategy.analyze();

      if (analysis.signal === 'WAIT' || analysis.signal === 'NEUTRAL') {
        return;
      }

      logger.info('Market Analysis:', analysis);

      const accountInfo = await this.binance.getAccountInfo();
      this.riskManager.updateBalance(parseFloat(accountInfo.totalWalletBalance));

      const riskCheck = this.riskManager.canTrade();
      if (!riskCheck.allowed) {
        logger.warn('Trading blocked by risk manager:', riskCheck.reason);
        return;
      }

      this.currentPositions = await this.binance.getPositions();

      if (await this.strategy.shouldEnterTrade(analysis, accountInfo, this.currentPositions, this.binance)) {
        await this.executeTrade(analysis);
      }

    } catch (error) {
      logger.error('Market analysis error:', error);
    }
  }

  async executeTrade(analysis) {
    try {
      const side = analysis.signal.includes('BUY') ? 'BUY' : 'SELL';
      
      // Obter posições atuais para cálculo correto da quantidade
      const currentPositions = await this.binance.getPositions();
      const positionSize = await this.strategy.getPositionSize(analysis, this.binance, currentPositions);
      
      if (positionSize <= 0) {
        logger.warn('Cannot execute trade: Position size is zero or negative');
        return;
      }
      
      const orderParams = {
        symbol: config.trading.symbol,
        side: side,
        type: 'MARKET',
        quantity: positionSize.toString()
      };

      // Para vendas, adicionar reduceOnly para fechar posição
      if (side === 'SELL') {
        orderParams.reduceOnly = true;
      }

      const validation = this.riskManager.validateOrder(orderParams, this.lastAccountInfo, currentPositions);
      if (!validation.valid) {
        logger.warn('Order validation failed:', validation.reason);
        return;
      }

      logger.info(`Executing ${side === 'BUY' ? 'BUY with entire USDT balance' : 'SELL entire position'}: ${side} ${positionSize} ${config.trading.symbol} at $${analysis.currentPrice}`);
      const order = await this.binance.placeFuturesOrder(orderParams);
      
      if (order && order.status === 'FILLED') {
        let tradePnL = null;
        
        // Para vendas (fechamento de posição), calcular P&L
        if (side === 'SELL') {
          // Pegar posições antes da venda para calcular P&L
          const positionsBeforeClose = await this.binance.getPositions();
          const positionToClose = positionsBeforeClose.find(pos => 
            pos.symbol === config.trading.symbol && parseFloat(pos.positionAmt) !== 0
          );
          
          if (positionToClose) {
            const entryPrice = parseFloat(positionToClose.entryPrice);
            const currentPrice = analysis.currentPrice;
            const positionAmount = parseFloat(positionToClose.positionAmt);
            
            // Calcular P&L corretamente baseado no tipo de posição
            if (positionAmount > 0) {
              // Posição LONG sendo fechada
              tradePnL = ((currentPrice - entryPrice) / entryPrice) * 100;
            } else if (positionAmount < 0) {
              // Posição SHORT sendo fechada
              tradePnL = ((entryPrice - currentPrice) / entryPrice) * 100;
            }
            
            this.strategy.recordTradeResult({ pnl: tradePnL, side, price: currentPrice });
          }
        }
        
        // Determinar tipo de operação baseado no lado da ordem
        let tradeType;
        let targets = null;
        
        if (side === 'BUY') {
          tradeType = 'ENTRY_LONG';
          // Calcular preços alvo para entradas
          const activeStrategy = this.strategy.strategyManager?.getActiveStrategy();
          targets = this.calculateTargetPrices(analysis.currentPrice, side, activeStrategy);
        } else if (side === 'SELL') {
          tradeType = 'EXIT';
        }
        
        // Obter todas as posições atuais com P&L para mostrar no alerta
        const allPositionsWithPnL = await this.binance.getPositionsWithPnL();
        
        await this.telegram.sendTradeAlert(tradeType, analysis, order, tradePnL, targets, allPositionsWithPnL);
        
        this.riskManager.recordTrade(tradePnL || 0);
        logger.info(`Trade executed successfully: ${side} ${positionSize} ${config.trading.symbol}${tradePnL ? ` - P&L: ${tradePnL.toFixed(2)}%` : ''}`);
      }

    } catch (error) {
      logger.error('Trade execution error:', error);
      await this.telegram.sendErrorAlert(error, 'Trade execution');
    }
  }

  async monitorPositions() {
    if (!this.isRunning) return;

    try {
      const currentPositions = await this.binance.getPositions();
      
      for (const position of currentPositions) {
        const analysis = this.strategy.analyze();
        const exitCheck = this.strategy.shouldExitTrade(analysis, position);
        
        if (exitCheck.exit) {
          await this.closePosition(position, exitCheck);
        } else {
          // Enviar atualização apenas para P&L significativo (>2%) e a cada 10 minutos
          if (Math.abs(exitCheck.pnl) > 2 && this.shouldSendPositionUpdate()) {
            // Calcular alvos para a posição atual
            const activeStrategy = this.strategy.strategyManager?.getActiveStrategy();
            const positionAmount = parseFloat(position.positionAmt);
            const side = positionAmount > 0 ? 'BUY' : 'SELL';
            const targets = this.calculateTargetPrices(parseFloat(position.entryPrice), side, activeStrategy);
            
            await this.telegram.sendPositionUpdate(position, exitCheck.pnl, targets);
            this.lastPositionUpdateTime = Date.now();
          }
        }
      }

    } catch (error) {
      logger.error('Position monitoring error:', error);
    }
  }

  async closePosition(position, exitInfo) {
    try {
      const order = await this.binance.closePosition(position.symbol);
      
      if (order) {
        let alertType = 'EXIT';
        if (exitInfo.reason.includes('Stop loss')) {
          alertType = 'STOP_LOSS';
        } else if (exitInfo.reason.includes('Take profit')) {
          alertType = 'TAKE_PROFIT';
        }

        const analysis = this.strategy.analyze();
        
        // Obter posições restantes com P&L para mostrar no alerta
        const remainingPositionsWithPnL = await this.binance.getPositionsWithPnL();
        
        await this.telegram.sendTradeAlert(alertType, analysis, order, exitInfo.pnl, null, remainingPositionsWithPnL);
        
        // Record trade result in strategy tracker
        this.strategy.recordTradeResult({ 
          pnl: exitInfo.pnl, 
          side: 'SELL', 
          price: analysis.currentPrice,
          reason: exitInfo.reason
        });
        
        this.riskManager.recordTrade(exitInfo.pnl);
        logger.info(`Position closed: ${position.symbol}, PnL: ${exitInfo.pnl.toFixed(2)}%`);
      }

    } catch (error) {
      logger.error('Error closing position:', error);
      await this.telegram.sendErrorAlert(error, 'Position closing');
    }
  }

  async sendDailyReport() {
    try {
      const riskMetrics = this.riskManager.getRiskMetrics();
      const strategyStats = this.strategy.getStrategyStats();
      
      const stats = {
        totalTrades: riskMetrics.dailyTrades,
        winningTrades: strategyStats.performance.wins || 0,
        losingTrades: strategyStats.performance.losses || 0,
        winRate: strategyStats.performance.winRate || 0,
        totalPnL: riskMetrics.dailyPnL,
        activeStrategy: strategyStats.activeStrategy?.name || 'None',
        strategyPerformance: strategyStats.performance,
        maxWin: 0,
        maxLoss: 0
      };

      await this.telegram.sendDailyReport(stats);
    } catch (error) {
      logger.error('Error sending daily report:', error);
    }
  }

  async sendPeriodicReport() {
    try {
      const analysis = this.strategy.analyze();
      const currentPositions = await this.binance.getPositions();
      
      // Processar posições para incluir PnL
      const processedPositions = currentPositions.map(position => {
        const markPrice = parseFloat(position.markPrice);
        const entryPrice = parseFloat(position.entryPrice);
        const positionAmount = parseFloat(position.positionAmt);
        
        let pnl = 0;
        if (positionAmount > 0) {
          // Posição LONG: lucro quando preço atual > preço entrada
          pnl = ((markPrice - entryPrice) / entryPrice) * 100;
        } else if (positionAmount < 0) {
          // Posição SHORT: lucro quando preço atual < preço entrada
          pnl = ((entryPrice - markPrice) / entryPrice) * 100;
        }
        
        return {
          symbol: position.symbol,
          pnl: pnl,
          side: positionAmount > 0 ? 'LONG' : 'SHORT',
          amount: Math.abs(positionAmount)
        };
      }).filter(pos => Math.abs(pos.pnl) > 0.01); // Filtrar posições muito pequenas

      const strategyStats = this.strategy.getStrategyStats();
      
      const stats = {
        symbol: config.trading.symbol,
        currentPrice: analysis.currentPrice?.toFixed(4) || 'N/A',
        activeStrategy: strategyStats.activeStrategy?.name || 'None',
        strategyScore: strategyStats.activeStrategy?.score || 'N/A',
        indicators: {
          hilo: analysis.hilo ? {
            trend: analysis.hilo.trend,
            value: analysis.hilo.value.toFixed(4),
            pricePosition: analysis.hilo.pricePosition,
            momentum: analysis.hilo.momentum.toFixed(2)
          } : null
        },
        positions: processedPositions,
        performance: strategyStats.performance,
        totalPnL: this.telegram.totalPnL,
        tradeCount: this.telegram.tradeCount
      };

      await this.telegram.sendPeriodicReport(stats);
      logger.info('Periodic report sent successfully');
    } catch (error) {
      logger.error('Error sending periodic report:', error);
    }
  }

  shouldSendPositionUpdate() {
    const tenMinutes = 10 * 60 * 1000; // 10 minutos em ms
    return (Date.now() - this.lastPositionUpdateTime) > tenMinutes;
  }

  async sendPnLUpdates() {
    if (!this.isRunning) return;

    try {
      const positionsWithPnL = await this.binance.getPositionsWithPnL();
      
      if (positionsWithPnL && positionsWithPnL.length > 0) {
        await this.telegram.sendPnLUpdate(positionsWithPnL);
        logger.info(`P&L update sent for ${positionsWithPnL.length} positions`);
      }
    } catch (error) {
      logger.error('Error sending P&L updates:', error);
    }
  }

  calculateTargetPrices(entryPrice, side, activeStrategy) {
    // Obter parâmetros da estratégia ativa ou usar padrões
    let stopLossPercent = config.trading.stopLossPercent;
    let takeProfitPercent = config.trading.takeProfitPercent;

    if (activeStrategy && activeStrategy.parameters) {
      stopLossPercent = activeStrategy.parameters.stop_loss || stopLossPercent;
      takeProfitPercent = activeStrategy.parameters.take_profit || takeProfitPercent;
    }

    let targets = {};

    if (side === 'BUY') {
      // Para posições LONG
      targets.takeProfit = entryPrice * (1 + takeProfitPercent / 100);
      targets.stopLoss = entryPrice * (1 - stopLossPercent / 100);
      targets.takeProfitPercent = `+${takeProfitPercent}`;
      targets.stopLossPercent = `-${stopLossPercent}`;
    } else if (side === 'SELL') {
      // Para posições SHORT (se implementarmos no futuro)
      targets.takeProfit = entryPrice * (1 - takeProfitPercent / 100);
      targets.stopLoss = entryPrice * (1 + stopLossPercent / 100);
      targets.takeProfitPercent = `+${takeProfitPercent}`;
      targets.stopLossPercent = `-${stopLossPercent}`;
    }

    return targets;
  }

  async checkExistingPositions() {
    try {
      logger.info('Checking for existing open positions...');
      
      const positions = await this.binance.getPositions();
      const openPositions = positions.filter(pos => parseFloat(pos.positionAmt) !== 0);
      
      if (openPositions.length === 0) {
        logger.info('No open positions found - starting fresh');
        await this.telegram.sendMessage('✅ Nenhuma posição aberta encontrada. Iniciando monitoramento...');
        return;
      }

      // Encontrou posições abertas
      logger.info(`Found ${openPositions.length} open position(s)`);
      
      for (const position of openPositions) {
        const symbol = position.symbol;
        const size = parseFloat(position.positionAmt);
        const entryPrice = parseFloat(position.entryPrice);
        const markPrice = parseFloat(position.markPrice);
        const unrealizedPnl = parseFloat(position.unRealizedPnl);
        const percentage = parseFloat(position.percentage);
        const side = size > 0 ? 'LONG' : 'SHORT';
        
        // Calcular P&L em porcentagem
        let pnlPercent = 0;
        if (side === 'LONG') {
          pnlPercent = ((markPrice - entryPrice) / entryPrice) * 100;
        } else {
          pnlPercent = ((entryPrice - markPrice) / entryPrice) * 100;
        }

        // Calcular targets baseado na posição existente
        const activeStrategy = this.strategy.strategyManager.getActiveStrategy();
        let stopLossPercent = config.trading.stopLossPercent;
        let takeProfitPercent = config.trading.takeProfitPercent;

        if (activeStrategy && activeStrategy.parameters) {
          stopLossPercent = activeStrategy.parameters.stop_loss || stopLossPercent;
          takeProfitPercent = activeStrategy.parameters.take_profit || takeProfitPercent;
        }

        const targets = this.calculateTargets(entryPrice, side === 'LONG' ? 'BUY' : 'SELL', stopLossPercent, takeProfitPercent);

        // Enviar notificação sobre posição encontrada
        const message = `🔄 POSIÇÃO EXISTENTE DETECTADA!\n\n` +
          `📊 **${symbol}** ${side}\n` +
          `💰 Tamanho: ${Math.abs(size).toFixed(4)}\n` +
          `🎯 Entrada: $${entryPrice.toFixed(4)}\n` +
          `📈 Preço Atual: $${markPrice.toFixed(4)}\n` +
          `💵 P&L: ${pnlPercent.toFixed(2)}% (${unrealizedPnl.toFixed(2)} USDT)\n\n` +
          `🎯 **Targets:**\n` +
          `✅ Take Profit: $${targets.takeProfit?.toFixed(4)} (${targets.takeProfitPercent}%)\n` +
          `❌ Stop Loss: $${targets.stopLoss?.toFixed(4)} (${targets.stopLossPercent}%)\n\n` +
          `🤖 Continuando monitoramento da posição...`;

        await this.telegram.sendMessage(message);
        
        logger.info(`Continuing monitoring for ${symbol} ${side} position - P&L: ${pnlPercent.toFixed(2)}%`);
      }

      // Atualizar posições atuais para o monitoramento
      this.currentPositions = positions;
      
    } catch (error) {
      logger.error('Error checking existing positions:', error);
      await this.telegram.sendErrorAlert(error, 'Position check on startup');
    }
  }

  async stop() {
    logger.info('Stopping Odin Trading Bot...');
    this.isRunning = false;

    if (this.analysisInterval) {
      clearInterval(this.analysisInterval);
    }

    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
    }

    if (this.dailyReportInterval) {
      clearInterval(this.dailyReportInterval);
    }

    if (this.periodicReportInterval) {
      clearInterval(this.periodicReportInterval);
    }

    if (this.pnlUpdateInterval) {
      clearInterval(this.pnlUpdateInterval);
    }

    // Fechar conexão WebSocket
    if (this.binance) {
      this.binance.stopWebSocket();
    }

    await this.telegram.sendStatusUpdate('OFFLINE', 'Bot parado');
    logger.info('Bot stopped successfully');
    
    process.exit(0);
  }
}

const bot = new OdinTradingBot();
bot.start().catch(error => {
  logger.error('Fatal error:', error);
  process.exit(1);
});