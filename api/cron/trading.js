// Vercel Cron Job - Executado a cada 5 minutos
import { BinanceService } from '../../src/services/binanceService.js';
import { TelegramService } from '../../src/services/telegramService.js';
import { StrategyManager } from '../../src/strategy/strategyManager.js';

let binanceService;
let telegramService;
let strategyManager;

export default async function handler(req, res) {
  try {
    // Verificar se é uma requisição de cron válida
    const authHeader = req.headers.authorization;
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Inicializar serviços se não existirem
    if (!binanceService) {
      binanceService = new BinanceService();
      telegramService = new TelegramService();
      strategyManager = new StrategyManager(binanceService, telegramService);
    }

    console.log(`[${new Date().toISOString()}] Executando análise de trading...`);

    // Executar análise de trading
    await strategyManager.analyzeMarket();

    res.status(200).json({
      success: true,
      message: 'Trading analysis completed',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Erro no cron job:', error);
    
    // Enviar erro para Telegram se possível
    if (telegramService) {
      try {
        await telegramService.sendMessage(`❌ Erro no bot Vercel: ${error.message}`);
      } catch (telegramError) {
        console.error('Erro ao enviar para Telegram:', telegramError);
      }
    }

    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
}