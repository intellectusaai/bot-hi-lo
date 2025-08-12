// Webhook para receber comandos do Telegram
import { TelegramService } from '../../src/services/telegramService.js';
import { BinanceService } from '../../src/services/binanceService.js';

let telegramService;
let binanceService;

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    // Inicializar serviços
    if (!telegramService) {
      telegramService = new TelegramService();
      binanceService = new BinanceService();
    }

    const update = req.body;
    
    if (update.message) {
      const chatId = update.message.chat.id;
      const text = update.message.text;

      // Verificar se é o chat autorizado
      if (chatId.toString() !== process.env.TELEGRAM_CHAT_ID) {
        return res.status(200).json({ success: true });
      }

      // Processar comandos
      switch (text) {
        case '/start':
          await telegramService.sendMessage('🤖 Bot Hi-Lo Vercel ativo!');
          break;

        case '/status':
          const balance = await binanceService.getAccountBalance();
          await telegramService.sendMessage(
            `📊 Status do Bot:\n` +
            `💰 Saldo USDT: ${balance.USDT || '0'}\n` +
            `🕒 Último update: ${new Date().toISOString()}\n` +
            `🌐 Servidor: Vercel Serverless`
          );
          break;

        case '/balance':
          const accountBalance = await binanceService.getAccountBalance();
          let balanceMsg = '💰 Saldos da conta:\n';
          Object.entries(accountBalance).forEach(([asset, amount]) => {
            if (parseFloat(amount) > 0) {
              balanceMsg += `${asset}: ${amount}\n`;
            }
          });
          await telegramService.sendMessage(balanceMsg);
          break;

        default:
          if (text.startsWith('/')) {
            await telegramService.sendMessage(
              '❓ Comandos disponíveis:\n' +
              '/start - Iniciar bot\n' +
              '/status - Status do bot\n' +
              '/balance - Saldo da conta'
            );
          }
      }
    }

    res.status(200).json({ success: true });

  } catch (error) {
    console.error('Erro no webhook Telegram:', error);
    res.status(500).json({ error: error.message });
  }
}