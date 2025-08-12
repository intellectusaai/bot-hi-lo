// Status da API - Dashboard simples
export default function handler(req, res) {
  const status = {
    service: 'Bot Hi-Lo Vercel',
    status: 'online',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'production',
    endpoints: {
      cron: '/api/cron/trading',
      webhook: '/api/webhook/telegram',
      status: '/api/status'
    },
    config: {
      symbol: process.env.SYMBOL || 'SOLUSDT',
      timeframe: process.env.TIMEFRAME || '1h',
      testnet: process.env.BINANCE_TESTNET === 'true'
    }
  };

  // HTML Dashboard simples
  if (req.headers.accept && req.headers.accept.includes('text/html')) {
    const html = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>Bot Hi-Lo Status</title>
        <meta charset="utf-8">
        <style>
            body { font-family: Arial, sans-serif; margin: 40px; background: #f5f5f5; }
            .container { background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
            .status { color: #28a745; font-weight: bold; }
            .info { background: #e9ecef; padding: 15px; border-radius: 5px; margin: 10px 0; }
            h1 { color: #333; }
            pre { background: #f8f9fa; padding: 15px; border-radius: 5px; overflow-x: auto; }
        </style>
    </head>
    <body>
        <div class="container">
            <h1>🤖 Bot Hi-Lo Status</h1>
            <div class="info">
                <strong>Status:</strong> <span class="status">ONLINE</span><br>
                <strong>Última atualização:</strong> ${status.timestamp}<br>
                <strong>Ambiente:</strong> ${status.environment}
            </div>
            <h3>Configuração</h3>
            <pre>${JSON.stringify(status.config, null, 2)}</pre>
            <h3>Endpoints</h3>
            <pre>${JSON.stringify(status.endpoints, null, 2)}</pre>
        </div>
    </body>
    </html>`;
    
    res.setHeader('Content-Type', 'text/html');
    return res.status(200).send(html);
  }

  // JSON Response
  res.status(200).json(status);
}