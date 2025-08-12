# Odin Binance Trading Bot

Bot de trading automatizado para futuros da Binance usando estratégia de Bandas de Bollinger + RSI no timeframe de 1 minuto.

## 📋 Características

- **Estratégia**: Bandas de Bollinger + RSI
- **Timeframe**: 1 minuto
- **Mercado**: Binance Futures
- **Comunicação**: Telegram Bot
- **Conexão**: WebSocket em tempo real (wss://fstream.binance.com/ws)
- **Ping/Pong**: Handling automático conforme especificação Binance
- **Reconexão**: Automática com fallback para porta 9443
- **Gestão de Risco**: Stop Loss, Take Profit, controle de drawdown
- **Logging**: Sistema completo de logs

## 🚀 Configuração

### 1. Instalar Dependências
```bash
npm install
```

### 2. Configurar Variáveis de Ambiente
Copie `.env.example` para `.env` e configure:

```bash
cp .env.example .env
```

Edite o arquivo `.env` com suas credenciais:
- `BINANCE_API_KEY`: Sua API key da Binance
- `BINANCE_SECRET_KEY`: Sua secret key da Binance
- `TELEGRAM_BOT_TOKEN`: Token do seu bot do Telegram
- `TELEGRAM_CHAT_ID`: ID do chat onde receber notificações

### 3. Configurações da Binance

1. Acesse [Binance API Management](https://www.binance.com/en/my/settings/api-management)
2. Crie uma nova API Key
3. Habilite "Futures Trading"
4. Configure IP whitelist (recomendado)
5. Use testnet primeiro (`USE_TESTNET=true`)

### 4. Configurar Telegram Bot

1. Fale com [@BotFather](https://t.me/botfather) no Telegram
2. Digite `/newbot` e siga as instruções
3. Copie o token fornecido
4. Para obter seu Chat ID:
   - Envie uma mensagem para seu bot
   - Acesse: `https://api.telegram.org/bot<TOKEN>/getUpdates`
   - Procure pelo "chat":{"id": number}

## 🎯 Estratégia de Trading

### Sinais de Compra (LONG)
- Preço toca na banda inferior de Bollinger
- RSI < 30 (sobrevenda)
- RSI < 50 com preço na banda inferior

### Sinais de Venda (SHORT)  
- Preço toca na banda superior de Bollinger
- RSI > 70 (sobrecompra)
- RSI > 50 com preço na banda superior

### Gestão de Risco
- Stop Loss: 2% (configurável)
- Take Profit: 3% (configurável)
- Máximo 3 posições simultâneas
- Perda máxima diária: $100
- Tamanho base da posição: 0.01 BTC

## 🏃‍♂️ Executar

### Modo Desenvolvimento
```bash
npm run dev
```

### Modo Produção
```bash
npm start
```

## 📊 Monitoramento

O bot envia notificações via Telegram para:
- Abertura de posições
- Fechamento de posições
- Ativação de stop loss/take profit
- Relatórios diários
- Alertas de erro
- Status do bot

## 🔌 Conexão WebSocket

### Especificações Técnicas
- **Endpoint Principal**: `wss://fstream.binance.com/ws`
- **Endpoint Alternativo**: `wss://fstream.binance.com:9443/ws` (fallback)
- **Ping Interval**: 20 segundos (conforme especificação Binance)
- **Pong Response**: Automático com payload copiado
- **Reconexão**: Automática com backoff exponencial
- **Timestamps**: Suporte para milissegundos e microssegundos

### Funcionalidades WebSocket
- ✅ Ping/Pong handling automático
- ✅ Reconexão automática em caso de desconexão
- ✅ Fallback para porta alternativa (9443)
- ✅ Stream de klines em tempo real (1 minuto)
- ✅ Processing de dados case-sensitive
- ✅ Timestamps em UTC (milissegundos)

## 🔧 Parâmetros Configuráveis

No arquivo `.env`:

```env
# Trading
SYMBOL=BTCUSDT
POSITION_SIZE=0.01
MAX_POSITIONS=3
STOP_LOSS_PERCENT=2
TAKE_PROFIT_PERCENT=3

# Indicadores
RSI_PERIOD=14
RSI_OVERSOLD=30
RSI_OVERBOUGHT=70
BB_PERIOD=20
BB_DEVIATION=2

# Risco
USE_TESTNET=true
MAX_DAILY_LOSS=100
```

## 🛡️ Segurança

- ✅ Use sempre testnet primeiro
- ✅ Configure IP whitelist na Binance
- ✅ Mantenha suas keys seguras
- ✅ Monitor logs regularmente
- ✅ Configure stop loss sempre

## 📝 Logs

Os logs são salvos em:
- `logs/combined.log` - Todos os logs
- `logs/error.log` - Apenas erros
- Console - Logs em tempo real

## ⚠️ Disclaimer

Este bot é para fins educacionais. Trading envolve riscos. Nunca invista mais do que pode perder. Teste sempre em testnet primeiro.

## 🤝 Suporte

Para dúvidas ou problemas, verifique os logs em `logs/` e monitore as mensagens do Telegram.