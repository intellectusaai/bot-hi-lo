const BinanceService = require('./src/services/binanceService');
const TradingStrategy = require('./src/strategy/tradingStrategy');
const RSI = require('./src/indicators/rsi');
const BollingerBands = require('./src/indicators/bollingerBands');
const MACD = require('./src/indicators/macd');
const config = require('./src/config/config');

async function nexusCompleteAnalysis() {
  try {
    console.log('🎯 === NEXUS TRADER - COMPLETE MARKET ANALYSIS === 🎯');
    console.log('📅 Date/Time:', new Date().toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo'}));
    console.log('📊 Symbol:', config.trading.symbol);
    console.log('⚙️  Timeframe: 15m analysis with 1h confirmation');
    console.log('');

    const binance = new BinanceService();
    await binance.initialize();
    
    const strategy = new TradingStrategy();
    await strategy.initialize();
    
    // Obter múltiplos timeframes para análise completa
    const currentPrice = await binance.getCurrentPrice(config.trading.symbol);
    const klines15m = await binance.getKlines(config.trading.symbol, '15m', 100);
    const klines1h = await binance.getKlines(config.trading.symbol, '1h', 50);
    const klines4h = await binance.getKlines(config.trading.symbol, '4h', 25);
    const accountInfo = await binance.getAccountInfo();
    const positions = await binance.getPositions();
    
    console.log('💰 ACCOUNT STATUS:');
    console.log('   Current Price: $' + currentPrice.toFixed(4));
    console.log('   Total Balance: $' + parseFloat(accountInfo.totalWalletBalance).toFixed(2));
    const usdtBalance = await binance.getUsdtBalance();
    console.log('   Available USDT: $' + usdtBalance.toFixed(2));
    console.log('   Max Position Size: $' + (usdtBalance * 0.95).toFixed(2));
    console.log('');

    // Análise de múltiplos timeframes
    console.log('📈 MULTI-TIMEFRAME ANALYSIS:');
    
    const timeframes = [
      { name: '15m', klines: klines15m, period: 15 },
      { name: '1h', klines: klines1h, period: 60 },
      { name: '4h', klines: klines4h, period: 240 }
    ];
    
    const analyses = {};
    
    for (const tf of timeframes) {
      const prices = tf.klines.map(k => parseFloat(k.close));
      const highs = tf.klines.map(k => parseFloat(k.high));
      const lows = tf.klines.map(k => parseFloat(k.low));
      
      const rsi = RSI.calculate(prices, 14);
      const bb = BollingerBands.calculate(prices, 20, 2);
      const macd = MACD.calculate(prices, 12, 26, 9);
      
      // Calcular mudança de preço nas últimas velas
      const priceChange1 = ((prices[prices.length-1] - prices[prices.length-2]) / prices[prices.length-2] * 100);
      const priceChange3 = ((prices[prices.length-1] - prices[prices.length-4]) / prices[prices.length-4] * 100);
      
      analyses[tf.name] = {
        rsi,
        bb,
        macd,
        priceChange1,
        priceChange3,
        trend: prices[prices.length-1] > prices[prices.length-10] ? 'BULLISH' : 'BEARISH',
        volatility: (Math.max(...prices.slice(-20)) - Math.min(...prices.slice(-20))) / currentPrice * 100
      };
      
      console.log(`   ${tf.name.toUpperCase()} Analysis:`);
      console.log(`      RSI: ${rsi ? rsi.toFixed(2) : 'N/A'} ${rsi < 30 ? '(OVERSOLD 🔥)' : rsi > 70 ? '(OVERBOUGHT ⚠️)' : '(NEUTRAL)'}`);
      console.log(`      Price Change (1 candle): ${priceChange1.toFixed(2)}%`);
      console.log(`      Price Change (3 candles): ${priceChange3.toFixed(2)}%`);
      console.log(`      Trend: ${analyses[tf.name].trend}`);
      console.log(`      Volatility: ${analyses[tf.name].volatility.toFixed(2)}%`);
      
      if (bb) {
        const bbPos = (currentPrice - bb.lower) / (bb.upper - bb.lower) * 100;
        console.log(`      Bollinger Position: ${bbPos.toFixed(1)}% ${bbPos < 20 ? '(NEAR LOWER 🔥)' : bbPos > 80 ? '(NEAR UPPER ⚠️)' : '(MIDDLE)'}`);
      }
      console.log('');
    }

    // Carregar dados na estratégia para análise
    for (const kline of klines15m) {
      strategy.addPriceData(parseFloat(kline.close));
    }

    const strategyAnalysis = strategy.analyze();
    const strategyStats = strategy.getStrategyStats();
    
    console.log('🎯 NEXUS STRATEGY ANALYSIS:');
    console.log('   Active Strategy:', strategyStats.activeStrategy?.name || 'None');
    console.log('   Strategy Score:', strategyStats.activeStrategy?.score || 'N/A');
    console.log('   Expected Win Rate:', (strategyStats.activeStrategy?.parameters?.win_rate || 0).toFixed(1) + '%');
    console.log('   Expected Return:', (strategyStats.activeStrategy?.parameters?.expected_return || 0).toFixed(2) + '%');
    console.log('   Stop Loss:', (strategyStats.activeStrategy?.parameters?.stop_loss || 0) + '%');
    console.log('   Take Profit:', (strategyStats.activeStrategy?.parameters?.take_profit || 0) + '%');
    console.log('');

    // Análise de confluência
    console.log('🔍 CONFLUENCE ANALYSIS:');
    let bullishSignals = 0;
    let bearishSignals = 0;
    let signals = [];
    
    // Verificar sinais em cada timeframe
    Object.keys(analyses).forEach(tf => {
      const analysis = analyses[tf];
      
      if (analysis.rsi && analysis.rsi < 35) {
        bullishSignals++;
        signals.push(`${tf.toUpperCase()}: RSI Oversold (${analysis.rsi.toFixed(1)})`);
      }
      
      if (analysis.rsi && analysis.rsi > 65) {
        bearishSignals++;
        signals.push(`${tf.toUpperCase()}: RSI Overbought (${analysis.rsi.toFixed(1)})`);
      }
      
      if (analysis.trend === 'BULLISH') {
        bullishSignals++;
        signals.push(`${tf.toUpperCase()}: Bullish Trend`);
      } else {
        bearishSignals++;
        signals.push(`${tf.toUpperCase()}: Bearish Trend`);
      }
      
      if (analysis.macd && analysis.macd.histogram > 0) {
        bullishSignals++;
        signals.push(`${tf.toUpperCase()}: MACD Bullish`);
      } else if (analysis.macd && analysis.macd.histogram < 0) {
        bearishSignals++;
        signals.push(`${tf.toUpperCase()}: MACD Bearish`);
      }
    });
    
    signals.forEach(signal => console.log('   ✓', signal));
    console.log('');
    console.log('   📊 Signal Summary:');
    console.log('      Bullish Signals:', bullishSignals, '🟢');
    console.log('      Bearish Signals:', bearishSignals, '🔴');
    console.log('      Net Bias:', bullishSignals > bearishSignals ? 'BULLISH 🚀' : 
                   bearishSignals > bullishSignals ? 'BEARISH 📉' : 'NEUTRAL ⚖️');
    console.log('');

    // Verificar posições atuais
    console.log('📋 CURRENT POSITIONS:');
    const activePositions = positions.filter(pos => parseFloat(pos.positionAmt) !== 0);
    
    if (activePositions.length > 0) {
      activePositions.forEach(pos => {
        const pnl = ((parseFloat(pos.markPrice) - parseFloat(pos.entryPrice)) / parseFloat(pos.entryPrice)) * 100;
        const adjustedPnl = pos.positionSide === 'SHORT' ? -pnl : pnl;
        const pnlEmoji = adjustedPnl > 0 ? '💰' : adjustedPnl < -1 ? '⚠️' : '⏸️';
        
        console.log(`   ${pnlEmoji} Position: ${pos.symbol}`);
        console.log(`      Size: ${pos.positionAmt} (${pos.positionSide})`);
        console.log(`      Entry: $${parseFloat(pos.entryPrice).toFixed(4)}`);
        console.log(`      Current: $${parseFloat(pos.markPrice).toFixed(4)}`);
        console.log(`      PnL: ${adjustedPnl.toFixed(2)}% ${pnlEmoji}`);
        console.log('');
      });
    } else {
      console.log('   No active positions - Ready for new opportunities! 🎯');
    }
    console.log('');

    // Decisão de trading
    console.log('🚨 NEXUS TRADER DECISION:');
    
    const shouldEnter = await strategy.shouldEnterTrade(strategyAnalysis, accountInfo, positions, binance);
    
    // Lógica de decisão aprimorada
    let finalDecision = 'WAIT';
    let decisionReason = 'Analyzing market conditions...';
    let confidence = 0;
    
    if (usdtBalance < 5.10) {
      finalDecision = 'INSUFFICIENT_FUNDS';
      decisionReason = `Insufficient USDT balance: $${usdtBalance.toFixed(2)} (minimum $5.10 required)`;
    } else if (activePositions.length > 0) {
      finalDecision = 'MONITOR_POSITION';
      decisionReason = 'Monitoring existing position';
    } else {
      // Avaliar confluência para decisão
      if (bullishSignals >= 3 && bullishSignals > bearishSignals + 1) {
        finalDecision = 'BUY';
        decisionReason = `Strong bullish confluence: ${bullishSignals} bullish vs ${bearishSignals} bearish signals`;
        confidence = Math.min(bullishSignals * 0.2, 1.0);
      } else if (bearishSignals >= 3 && bearishSignals > bullishSignals + 1) {
        finalDecision = 'WAIT_FOR_LONG_SETUP';
        decisionReason = `Bearish confluence detected: ${bearishSignals} bearish vs ${bullishSignals} bullish signals - waiting for better entry`;
        confidence = 0.3;
      } else if (analyses['15m'].rsi && analyses['15m'].rsi < 25) {
        finalDecision = 'BUY';
        decisionReason = `Extreme oversold condition on 15m: RSI ${analyses['15m'].rsi.toFixed(1)}`;
        confidence = 0.7;
      }
    }
    
    console.log('   🎯 Decision:', finalDecision);
    console.log('   📝 Reason:', decisionReason);
    console.log('   🎲 Confidence:', (confidence * 100).toFixed(0) + '%');
    console.log('');
    
    if (finalDecision === 'BUY' && confidence > 0.5) {
      const entryPrice = currentPrice;
      const stopLoss = entryPrice * (1 - (strategyStats.activeStrategy?.parameters?.stop_loss || 2) / 100);
      const takeProfit = entryPrice * (1 + (strategyStats.activeStrategy?.parameters?.take_profit || 4) / 100);
      const positionSize = (usdtBalance * 0.95) / entryPrice;
      const risk = (entryPrice - stopLoss) / entryPrice * 100;
      const reward = (takeProfit - entryPrice) / entryPrice * 100;
      const riskReward = reward / risk;
      
      console.log('📊 TRADE SETUP:');
      console.log(`   📈 Action: LONG ${config.trading.symbol}`);
      console.log(`   💵 Entry Price: $${entryPrice.toFixed(4)}`);
      console.log(`   🛑 Stop Loss: $${stopLoss.toFixed(4)} (-${risk.toFixed(1)}%)`);
      console.log(`   🎯 Take Profit: $${takeProfit.toFixed(4)} (+${reward.toFixed(1)}%)`);
      console.log(`   📏 Position Size: ${positionSize.toFixed(6)} ${config.trading.symbol.replace('USDT', '')}`);
      console.log(`   💰 Position Value: $${(positionSize * entryPrice).toFixed(2)}`);
      console.log(`   ⚖️  Risk/Reward: 1:${riskReward.toFixed(2)}`);
      console.log('');
      
      console.log('🔥 EXECUTE TRADE? This analysis suggests a HIGH-PROBABILITY setup!');
    } else {
      console.log('⏳ RECOMMENDATION: Continue monitoring. Current conditions do not meet high-probability criteria.');
    }
    
    console.log('');
    console.log('═══════════════════════════════════════════════════');
    console.log('🧠 NEXUS TRADER - Intelligent Analysis Complete');
    console.log('📊 Market scanned across multiple timeframes');
    console.log('⚡ Ready for next market opportunity');
    console.log('═══════════════════════════════════════════════════');
    
  } catch (error) {
    console.error('❌ Nexus Trader Analysis Error:', error.message);
    console.error('🔧 Check connection and try again');
  }
}

nexusCompleteAnalysis();