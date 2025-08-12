# 🚀 Deploy Bot Hi-Lo no Vercel

## ⚠️ IMPORTANTE - Limitações do Vercel

O Vercel é uma plataforma serverless, não ideal para bots de trading que precisam rodar 24/7. Esta implementação usa:

- **Cron Jobs** (executam a cada 5 minutos - máximo gratuito)
- **API Routes** para webhooks do Telegram
- **Armazenamento temporário** (dados são perdidos entre execuções)

**Para trading real, recomendamos VPS**. Use esta versão para:
- ✅ Testes e desenvolvimento  
- ✅ Alertas e notificações
- ✅ Análises periódicas
- ❌ Trading contínuo 24/7

## 🚀 Deploy no Vercel

### 1. Preparar Repositório

O repositório já está pronto para Vercel com:
- `vercel.json` - Configuração do projeto
- `api/` - API Routes e Cron Jobs
- `public/` - Dashboard web

### 2. Deploy via GitHub

1. **Conectar ao Vercel:**
   - Vá para [vercel.com](https://vercel.com)
   - Login com GitHub
   - Clique "New Project"
   - Selecione `intellectusaai/bot-hi-lo`

2. **Configurar Variáveis de Ambiente:**
   ```
   BINANCE_API_KEY=sua_chave_binance
   BINANCE_SECRET_KEY=sua_secret_binance
   TELEGRAM_BOT_TOKEN=seu_token_telegram
   TELEGRAM_CHAT_ID=seu_chat_id
   BINANCE_TESTNET=false
   SYMBOL=SOLUSDT
   TIMEFRAME=1h
   INVESTMENT_AMOUNT=10
   CRON_SECRET=seu_secret_aleatorio
   ```

3. **Deploy:**
   - Clique "Deploy"
   - Aguarde a construção (1-2 minutos)

### 3. Deploy via CLI

```bash
# Instalar Vercel CLI
npm i -g vercel

# Login
vercel login

# Deploy
vercel

# Configurar variáveis
vercel env add BINANCE_API_KEY
vercel env add BINANCE_SECRET_KEY
vercel env add TELEGRAM_BOT_TOKEN
vercel env add TELEGRAM_CHAT_ID
# ... adicionar todas as variáveis
```

### 4. Configurar Webhook do Telegram

Após o deploy, configure o webhook:

```bash
curl -X POST "https://api.telegram.org/bot<SEU_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://seu-projeto.vercel.app/api/webhook/telegram"}'
```

## 📊 Endpoints Disponíveis

| Endpoint | Método | Descrição |
|----------|---------|-----------|
| `/` | GET | Dashboard web |
| `/api/status` | GET | Status da API |
| `/api/cron/trading` | POST | Cron job de trading |
| `/api/webhook/telegram` | POST | Webhook Telegram |

## 🔧 Configuração dos Cron Jobs

O Vercel executa automaticamente:
- **Análise de mercado:** A cada 5 minutos
- **Limitações gratuitas:** 100 execuções/dia

### Planos Vercel:
- **Hobby (Free):** 100 cron jobs/dia
- **Pro ($20/mês):** 1000 cron jobs/dia  
- **Enterprise:** Ilimitado

## 🎛️ Comandos Telegram

Após configurar o webhook:

| Comando | Descrição |
|---------|-----------|
| `/start` | Iniciar bot |
| `/status` | Status e saldo |
| `/balance` | Saldos da conta |

## 📝 Logs e Monitoramento

### Ver logs no Vercel:
1. Dashboard Vercel → Seu Projeto
2. Functions → Ver execuções
3. Real-time logs durante execução

### Dashboard:
- Acesse: `https://seu-projeto.vercel.app`
- Status em tempo real
- Links para GitHub e API

## 🔄 Atualizações

Deploy automático a cada commit no GitHub:
1. Faça alterações localmente
2. `git push origin main`
3. Vercel faz deploy automático

## ⚙️ Estrutura do Projeto

```
projeto/
├── api/
│   ├── cron/
│   │   └── trading.js          # Cron job principal
│   ├── webhook/
│   │   └── telegram.js         # Webhook Telegram
│   └── status.js               # API status
├── public/
│   └── index.html              # Dashboard web
├── src/                        # Código do bot (reutilizado)
└── vercel.json                 # Configuração Vercel
```

## 🚨 Limitações e Considerações

### Limitações do Vercel:
❌ **Execução contínua** - Apenas cron jobs  
❌ **Estado persistente** - Sem banco de dados  
❌ **Timeout** - Máximo 10s por função  
❌ **Memória limitada** - 1GB máximo  

### Para trading real:
✅ **Use VPS** para execução 24/7  
✅ **Esta versão** apenas para testes  

## 🛠️ Troubleshooting

### Problema: Cron não executa
**Solução:** Verificar se `CRON_SECRET` está configurado

### Problema: Telegram não responde  
**Solução:** Verificar webhook configurado corretamente

### Problema: Erro de API Binance
**Solução:** Verificar chaves e permissões

### Logs de erro:
1. Vercel Dashboard → Functions
2. Ver execuções recentes
3. Clicar para ver logs detalhados

## 🎯 Quando Usar Esta Versão

✅ **Ideal para:**
- Desenvolvimento e testes
- Alertas de preços
- Análises periódicas
- Dashboards de monitoramento

❌ **NÃO usar para:**
- Trading automático 24/7
- Estratégias que precisam de execução imediata
- Armazenamento de dados críticos

---

**Para trading profissional, use a versão VPS:** [VPS_DEPLOY.md](VPS_DEPLOY.md)