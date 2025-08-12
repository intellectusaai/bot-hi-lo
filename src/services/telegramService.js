const TelegramBot = require('node-telegram-bot-api');
const config = require('../config/config');
const logger = require('../utils/logger');

class TelegramService {
  constructor() {
    this.bot = null;
    this.chatId = config.telegram.chatId;
    this.isConnected = false;
    
    // Tracking de P&L total
    this.totalPnL = 0;
    this.sessionStartTime = new Date();
    this.tradeCount = 0;
  }

  async initialize() {
    try {
      this.bot = new TelegramBot(config.telegram.botToken, { polling: false });
      
      await this.bot.getMe();
      this.isConnected = true;
      
      logger.info('Telegram bot initialized successfully');
      await this.sendMessage(`🚀 <b>ODIN INTEGRATED STRATEGIES BOT v3.0</b>\n\n📊 Sistema de múltiplas estratégias carregado\n🎯 Estratégias com Score 100/100\n⚡ <b>Alavancagem: ${config.trading.leverage}x</b>\n✅ Pronto para operar!`);
      
      return true;
    } catch (error) {
      logger.error('Failed to initialize Telegram bot:', error.message);
      return false;
    }
  }

  async sendMessage(message) {
    if (!this.isConnected || !this.bot) {
      logger.warn('Telegram bot not connected, message not sent');
      return false;
    }

    try {
      // Limitar tamanho da mensagem
      const maxLength = 4000;
      let messageToSend = message;
      if (message.length > maxLength) {
        messageToSend = message.substring(0, maxLength - 50) + '\n\n... (mensagem truncada)';
      }
      
      await this.bot.sendMessage(this.chatId, messageToSend, { 
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
      return true;
    } catch (error) {
      logger.error('Error sending Telegram message:', error.message);
      // Tentar enviar sem HTML se falhar
      try {
        await this.bot.sendMessage(this.chatId, message.replace(/<[^>]*>/g, ''));
        return true;
      } catch (secondError) {
        logger.error('Error sending plain text message:', secondError.message);
        return false;
      }
    }
  }

  async sendTradeAlert(type, analysis, orderResult = null, tradePnL = null, targets = null, currentPositions = null) {
    let emoji = '';
    let action = '';
    let isEntry = false;
    
    switch (type) {
      case 'ENTRY_LONG':
        emoji = '🟢';
        action = 'ENTRADA LONG';
        isEntry = true;
        this.tradeCount++;
        break;
      case 'ENTRY_SHORT':
        emoji = '🔴';
        action = 'ENTRADA SHORT';
        isEntry = true;
        this.tradeCount++;
        break;
      case 'EXIT':
        emoji = '⚪';
        action = 'FECHAMENTO DE POSIÇÃO';
        break;
      case 'STOP_LOSS':
        emoji = '🛑';
        action = 'STOP LOSS ACIONADO';
        break;
      case 'TAKE_PROFIT':
        emoji = '🎯';
        action = 'TAKE PROFIT ATINGIDO';
        break;
    }

    let message = `${emoji} <b>${action}</b>\n`;
    message += `📊 <b>${config.trading.symbol}</b> - $${analysis.currentPrice.toFixed(4)}\n`;
    message += `⚡ <b>Alavancagem: ${config.trading.leverage}x</b>\n`;
    
    // Para entradas, mostrar detalhes da estratégia
    if (isEntry) {
      if (analysis.activeStrategy) {
        message += `🎯 Estratégia: <b>${analysis.activeStrategy}</b>\n`;
      }
      
      // Mostrar Hi-LO apenas se disponível e relevante
      if (analysis.hilo) {
        const trendEmoji = analysis.hilo.trend === 'UP' ? '📈' : analysis.hilo.trend === 'DOWN' ? '📉' : '➡️';
        message += `${trendEmoji} Hi-LO: <b>${analysis.hilo.trend}</b> - ${analysis.hilo.pricePosition}\n`;
      }
      
      if (orderResult && orderResult.origQty) {
        message += `📦 Quantidade: <b>${orderResult.origQty}</b>\n`;
      }
      
      // Mostrar preços alvo para entradas
      if (targets) {
        message += `\n🎯 <b>ALVOS DA OPERAÇÃO:</b>\n`;
        if (targets.takeProfit) {
          message += `💰 Take Profit: <b>$${targets.takeProfit.toFixed(4)}</b> (+${targets.takeProfitPercent}%)\n`;
        }
        if (targets.stopLoss) {
          message += `🛑 Stop Loss: <b>$${targets.stopLoss.toFixed(4)}</b> (${targets.stopLossPercent}%)\n`;
        }
      }
    }

    // Para saídas, mostrar P&L de forma mais compacta
    if ((type === 'EXIT' || type === 'STOP_LOSS' || type === 'TAKE_PROFIT') && tradePnL !== null) {
      const pnlEmoji = tradePnL >= 0 ? '💰' : '💸';
      const pnlSign = tradePnL >= 0 ? '+' : '';
      this.totalPnL += tradePnL;
      
      message += `${pnlEmoji} P&L: <b>${pnlSign}${tradePnL.toFixed(2)}%</b>\n`;
      message += `📊 Total Sessão: <b>${this.totalPnL >= 0 ? '+' : ''}${this.totalPnL.toFixed(2)}%</b> (${this.tradeCount} trades)\n`;
      
      if (orderResult && orderResult.origQty) {
        message += `📦 Quantidade: <b>${orderResult.origQty}</b>\n`;
      }
    }

    // Para TODAS as operações, mostrar P&L de posições existentes
    if (currentPositions && currentPositions.length > 0) {
      message += `\n💼 <b>POSIÇÕES ATIVAS:</b>\n`;
      currentPositions.forEach(position => {
        const pnlEmoji = position.pnlPercent >= 0 ? '💰' : '💸';
        const pnlSign = position.pnlPercent >= 0 ? '+' : '';
        const sideEmoji = position.positionSide === 'LONG' ? '🟢' : '🔴';
        
        message += `${pnlEmoji}${sideEmoji} ${position.positionSide} ${position.symbol}: <b>${pnlSign}${position.pnlPercent.toFixed(2)}%</b>\n`;
        message += `   💰 Entrada: $${position.entryPrice.toFixed(4)} | Atual: $${position.currentPrice.toFixed(4)}\n`;
        message += `   💲 P&L Real: <b>$${position.unrealizedPnl.toFixed(2)}</b>\n`;
      });
    }

    message += `\n⏰ ${new Date().toLocaleTimeString('pt-BR')}`;

    await this.sendMessage(message);
  }

  async sendPositionUpdate(position, pnl, targets = null) {
    const pnlEmoji = pnl >= 0 ? '💰' : '💸';
    const positionAmount = parseFloat(position.positionAmt);
    const positionType = positionAmount > 0 ? 'LONG' : 'SHORT';
    
    let message = `${pnlEmoji} <b>POSIÇÃO ${positionType}</b>\n`;
    message += `📊 <b>${position.symbol}</b>\n`;
    message += `📦 Qtd: <b>${Math.abs(positionAmount).toFixed(2)}</b>\n`;
    message += `🎯 Entrada: <b>$${parseFloat(position.entryPrice).toFixed(4)}</b>\n`;
    message += `💰 Atual: <b>$${parseFloat(position.markPrice).toFixed(4)}</b>\n`;
    message += `📊 P&L: <b>${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}%</b>\n`;
    
    // Mostrar distância dos alvos se disponível
    if (targets) {
      const currentPrice = parseFloat(position.markPrice);
      if (targets.takeProfit) {
        const distanceToTP = ((targets.takeProfit - currentPrice) / currentPrice) * 100;
        message += `🎯 TP: $${targets.takeProfit.toFixed(4)} (${distanceToTP >= 0 ? '+' : ''}${distanceToTP.toFixed(2)}%)\n`;
      }
      if (targets.stopLoss) {
        const distanceToSL = ((targets.stopLoss - currentPrice) / currentPrice) * 100;
        message += `🛑 SL: $${targets.stopLoss.toFixed(4)} (${distanceToSL.toFixed(2)}%)\n`;
      }
    }
    
    message += `\n⏰ ${new Date().toLocaleTimeString('pt-BR')}`;

    await this.sendMessage(message);
  }

  async sendDailyReport(stats) {
    let message = `📊 <b>RELATÓRIO DIÁRIO - ODIN v3.0</b>\n`;
    message += `Data: <b>${new Date().toLocaleDateString('pt-BR')}</b>\n\n`;
    
    // Estratégia ativa
    if (stats.activeStrategy) {
      message += `🎯 <b>Estratégia Ativa:</b> ${stats.activeStrategy}\n\n`;
    }
    
    message += `📈 Trades Realizados: <b>${stats.totalTrades}</b>\n`;
    message += `✅ Trades Vencedores: <b>${stats.winningTrades}</b>\n`;
    message += `❌ Trades Perdedores: <b>${stats.losingTrades}</b>\n`;
    message += `🎯 Taxa de Acerto: <b>${stats.winRate}%</b>\n`;
    message += `💰 PnL Total: <b>${stats.totalPnL}%</b>\n`;
    
    // Performance da estratégia
    if (stats.strategyPerformance) {
      message += `\n📈 <b>Performance da Estratégia:</b>\n`;
      message += `Win Rate Atual: <b>${stats.strategyPerformance.winRate}%</b>\n`;
      message += `PnL Estratégia: <b>${stats.strategyPerformance.totalPnL}%</b>\n`;
    }
    
    message += `\n📊 Maior Ganho: <b>${stats.maxWin.toFixed(2)}%</b>\n`;
    message += `📉 Maior Perda: <b>${stats.maxLoss.toFixed(2)}%</b>\n`;

    await this.sendMessage(message);
  }

  async sendErrorAlert(error, context = '') {
    const message = `⚠️ <b>ERRO DETECTADO</b>\n` +
                   `Contexto: <i>${context}</i>\n` +
                   `Erro: <code>${error.message}</code>\n` +
                   `⏰ ${new Date().toLocaleString('pt-BR')}`;

    await this.sendMessage(message);
  }

  async sendStatusUpdate(status, details = '') {
    const emoji = status === 'ONLINE' ? '🟢' : 
                  status === 'INITIALIZING' ? '🟡' :
                  status === 'STRATEGY_LOADED' ? '🎯' : '🔴';
    let message = `${emoji} <b>STATUS DO BOT: ${status}</b>\n`;
    
    if (details) {
      message += `${details}\n`;
    }
    
    message += `⏰ ${new Date().toLocaleString('pt-BR')}`;

    await this.sendMessage(message);
  }

  async sendPnLUpdate(currentPositions) {
    if (!currentPositions || currentPositions.length === 0) {
      return; // Não enviar se não há posições
    }

    let message = `💼 <b>UPDATE P&L - POSIÇÕES ATIVAS</b>\n`;
    message += `⏰ ${new Date().toLocaleTimeString('pt-BR')}\n`;
    message += `⚡ <b>Alavancagem: ${config.trading.leverage}x</b>\n\n`;
    
    let totalPnL = 0;
    let totalUnrealizedPnL = 0;
    
    currentPositions.forEach(position => {
      const pnlEmoji = position.pnlPercent >= 0 ? '💰' : '💸';
      const pnlSign = position.pnlPercent >= 0 ? '+' : '';
      const sideEmoji = position.positionSide === 'LONG' ? '🟢' : '🔴';
      
      totalPnL += position.pnlPercent;
      totalUnrealizedPnL += position.unrealizedPnl;
      
      message += `${pnlEmoji}${sideEmoji} <b>${position.positionSide} ${position.symbol}</b>\n`;
      message += `📊 P&L: <b>${pnlSign}${position.pnlPercent.toFixed(2)}%</b>\n`;
      message += `💰 Entrada: $${position.entryPrice.toFixed(4)}\n`;
      message += `📈 Atual: $${position.currentPrice.toFixed(4)}\n`;
      message += `💲 P&L Real: <b>$${position.unrealizedPnl.toFixed(2)}</b>\n`;
      message += `📦 Quantidade: ${position.positionSize.toFixed(2)}\n\n`;
    });
    
    // Total geral
    const totalEmoji = totalPnL >= 0 ? '💰' : '💸';
    const totalSign = totalPnL >= 0 ? '+' : '';
    message += `${totalEmoji} <b>TOTAL P&L: ${totalSign}${totalPnL.toFixed(2)}%</b>\n`;
    message += `💲 <b>TOTAL REAL: $${totalUnrealizedPnL.toFixed(2)}</b>`;

    await this.sendMessage(message);
  }

  async sendPeriodicReport(stats) {
    let message = `📋 <b>RELATÓRIO HORÁRIO - SOLANA HI-LO</b>\n`;
    message += `⏰ ${new Date().toLocaleString('pt-BR')}\n\n`;
    
    // Status do bot
    message += `🎯 <b>${stats.activeStrategy || 'Nenhuma'}</b>\n`;
    message += `📊 <b>${stats.symbol}</b> - $${stats.currentPrice}\n`;
    message += `⚡ <b>Alavancagem: ${config.trading.leverage}x</b>\n\n`;
    
    // Indicadores Hi-LO
    if (stats.indicators && stats.indicators.hilo) {
      const trendEmoji = stats.indicators.hilo.trend === 'UP' ? '📈' : 
                         stats.indicators.hilo.trend === 'DOWN' ? '📉' : '➡️';
      message += `${trendEmoji} <b>Hi-LO: ${stats.indicators.hilo.trend}</b>\n`;
      message += `📍 Posição: <b>${stats.indicators.hilo.pricePosition}</b>\n`;
      message += `⚡ Momentum: <b>${stats.indicators.hilo.momentum}</b>\n`;
      message += `🎚️ Valor: <b>${stats.indicators.hilo.value}</b>\n\n`;
    }
    
    // Performance da sessão
    const sessionHours = ((Date.now() - this.sessionStartTime) / (1000 * 60 * 60)).toFixed(1);
    message += `💼 <b>PERFORMANCE DA SESSÃO:</b>\n`;
    message += `📈 Trades Realizados: <b>${stats.tradeCount || 0}</b>\n`;
    message += `💰 P&L Total: <b>${stats.totalPnL >= 0 ? '+' : ''}${stats.totalPnL?.toFixed(2) || 0}%</b>\n`;
    message += `⏱️ Tempo Ativo: <b>${sessionHours}h</b>\n\n`;
    
    // Posições
    if (stats.positions && stats.positions.length > 0) {
      message += `📊 <b>Posições Ativas:</b>\n`;
      stats.positions.forEach(pos => {
        const pnlEmoji = pos.pnl >= 0 ? '💰' : '💸';
        const sideEmoji = pos.side === 'LONG' ? '🟢' : '🔴';
        message += `${pnlEmoji}${sideEmoji} ${pos.side} ${pos.symbol}: <b>${pos.pnl >= 0 ? '+' : ''}${pos.pnl.toFixed(2)}%</b>\n`;
      });
    } else {
      message += `📊 <b>Posições:</b> Aguardando sinal Hi-LO\n`;
    }
    
    message += `\n🔄 <i>Próximo relatório em 1 hora</i>`;

    await this.sendMessage(message);
  }
}

module.exports = TelegramService;