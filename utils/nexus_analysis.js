const BinanceService = require('./src/services/binanceService');
const TradingStrategy = require('./src/strategy/tradingStrategy');
const config = require('./src/config/config');

async function nexusTraderAnalysis() {
  try {
    console.log('=== NEXUS TRADER - MARKET ANALYSIS & EXECUTION ===');
    console.log('Date:', new Date().toLocaleString());
    console.log('Symbol:', config.trading.symbol);
    console.log('');

    const binance = new BinanceService();
    await binance.initialize();
    
    const strategy = new TradingStrategy();
    await strategy.initialize();
    
    // Obter dados de mercado atuais
    const currentPrice = await binance.getCurrentPrice(config.trading.symbol);
    const klines = await binance.getKlines(config.trading.symbol, '15m', 100);
    const accountInfo = await binance.getAccountInfo();
    const positions = await binance.getPositions();
    
    console.log('Current Price: $' + currentPrice.toFixed(4));
    console.log('Account Balance: $' + parseFloat(accountInfo.totalWalletBalance).toFixed(2));
    const usdtBalance = await binance.getUsdtBalance();
    console.log('Available USDT: $' + usdtBalance.toFixed(2));
    console.log('');

    // Carregar dados históricos na estratégia
    for (const kline of klines) {
      strategy.addPriceData(parseFloat(kline.close));
    }

    // Análise técnica completa
    const analysis = strategy.analyze();
    
    console.log('=== TECHNICAL ANALYSIS ===');
    console.log('Current Price:', analysis.currentPrice ? '$' + analysis.currentPrice.toFixed(4) : 'N/A');
    console.log('RSI (14):', analysis.rsi ? analysis.rsi.toFixed(2) : 'N/A');
    
    if (analysis.bollingerBands) {
      console.log('Bollinger Bands:');
      console.log('  Upper:', '$' + analysis.bollingerBands.upper.toFixed(4));
      console.log('  Middle:', '$' + analysis.bollingerBands.middle.toFixed(4));  
      console.log('  Lower:', '$' + analysis.bollingerBands.lower.toFixed(4));
      
      const bbPosition = (analysis.currentPrice - analysis.bollingerBands.lower) / 
                        (analysis.bollingerBands.upper - analysis.bollingerBands.lower);
      console.log('  Position in BB:', (bbPosition * 100).toFixed(1) + '%');
    }
    
    if (analysis.stochastic) {
      console.log('Stochastic K:', analysis.stochastic.k.toFixed(2));
      console.log('Stochastic Status:', 
        analysis.stochastic.oversold ? 'OVERSOLD' : 
        analysis.stochastic.overbought ? 'OVERBOUGHT' : 'NEUTRAL');
    }
    
    console.log('');

    // Verificar estratégias ativas
    const strategyStats = strategy.getStrategyStats();
    console.log('=== ACTIVE STRATEGY ===');
    if (strategyStats.activeStrategy) {
      const activeStrat = strategyStats.activeStrategy;
      console.log('Strategy Name:', activeStrat.name);
      console.log('Strategy Score:', activeStrat.score);
      console.log('Expected Win Rate:', activeStrat.parameters?.win_rate + '%' || 'N/A');
      console.log('Stop Loss:', activeStrat.parameters?.stop_loss + '%' || 'N/A');
      console.log('Take Profit:', activeStrat.parameters?.take_profit + '%' || 'N/A');
    } else {
      console.log('No active strategy loaded');
    }
    console.log('');

    // Verificar posições atuais
    console.log('=== CURRENT POSITIONS ===');
    const activePositions = positions.filter(pos => parseFloat(pos.positionAmt) !== 0);
    
    if (activePositions.length > 0) {
      activePositions.forEach(pos => {
        const pnl = ((parseFloat(pos.markPrice) - parseFloat(pos.entryPrice)) / parseFloat(pos.entryPrice)) * 100;
        const adjustedPnl = pos.positionSide === 'SHORT' ? -pnl : pnl;
        
        console.log(`Position: ${pos.symbol}`);
        console.log(`  Size: ${pos.positionAmt}`);
        console.log(`  Entry Price: $${parseFloat(pos.entryPrice).toFixed(4)}`);
        console.log(`  Mark Price: $${parseFloat(pos.markPrice).toFixed(4)}`);
        console.log(`  PnL: ${adjustedPnl.toFixed(2)}%`);
        console.log('');
      });
    } else {
      console.log('No active positions');
    }
    console.log('');

    // Gerar sinal de trading
    console.log('=== NEXUS TRADER SIGNAL ===');
    console.log('Signal:', analysis.signal);
    console.log('Reason:', analysis.reason);
    console.log('Strength:', analysis.strength || 0);
    
    if (analysis.activeStrategy) {
      console.log('Based on Strategy:', analysis.activeStrategy);
    }
    console.log('');

    // Verificar se deve executar trade
    const shouldEnter = await strategy.shouldEnterTrade(analysis, accountInfo, positions, binance);
    
    if (shouldEnter && (analysis.signal === 'BUY' || analysis.signal === 'STRONG_BUY' || 
                       analysis.signal === 'SELL' || analysis.signal === 'STRONG_SELL')) {
      
      const positionSize = await strategy.getPositionSize(analysis, binance, positions);
      
      console.log('=== TRADE RECOMMENDATION ===');
      console.log('Action:', analysis.signal);
      console.log('Entry Price:', '$' + analysis.currentPrice.toFixed(4));
      console.log('Position Size:', positionSize);
      
      if (analysis.signal.includes('BUY')) {
        const stopLoss = analysis.currentPrice * (1 - (strategyStats.activeStrategy?.parameters?.stop_loss || 2) / 100);
        const takeProfit = analysis.currentPrice * (1 + (strategyStats.activeStrategy?.parameters?.take_profit || 4) / 100);
        console.log('Stop Loss:', '$' + stopLoss.toFixed(4));
        console.log('Take Profit:', '$' + takeProfit.toFixed(4));
        console.log('Risk/Reward:', (strategyStats.activeStrategy?.parameters?.take_profit || 4) / (strategyStats.activeStrategy?.parameters?.stop_loss || 2));
      }
    } else {
      console.log('=== NO TRADE SIGNAL ===');
      if (!shouldEnter) {
        console.log('Reason: Trade conditions not met');
      } else {
        console.log('Reason: Signal is WAIT/NEUTRAL');
      }
    }
    
    console.log('');
    console.log('=== NEXUS TRADER ANALYSIS COMPLETE ===');
    
  } catch (error) {
    console.error('Nexus Trader Analysis Error:', error.message);
  }
}

nexusTraderAnalysis();