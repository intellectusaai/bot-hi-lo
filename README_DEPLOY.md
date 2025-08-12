# 🚀 Deploy Rápido - Bot Hi-Lo

## Instalação Automática (Recomendado)

### 1-Click Install no VPS:

```bash
curl -fsSL https://raw.githubusercontent.com/intellectusaai/bot-hi-lo/main/install.sh | bash
```

**OU download manual:**

```bash
wget https://raw.githubusercontent.com/intellectusaai/bot-hi-lo/main/install.sh
chmod +x install.sh
./install.sh
```

## Configuração Rápida

### 1. Configure suas chaves:
```bash
cd ~/bot-hi-lo
nano .env
```

### 2. Inicie o bot:
```bash
./start.sh
```

### 3. Verifique se está funcionando:
```bash
./status.sh
./logs.sh
```

## Comandos Essenciais

| Comando | Descrição |
|---------|-----------|
| `./start.sh` | Iniciar bot |
| `./stop.sh` | Parar bot |
| `./restart.sh` | Reiniciar bot |
| `./status.sh` | Ver status |
| `./logs.sh` | Ver logs em tempo real |
| `./update.sh` | Atualizar bot |

## Configuração .env

```env
# Binance API
BINANCE_API_KEY=sua_chave_aqui
BINANCE_SECRET_KEY=sua_secret_aqui
BINANCE_TESTNET=false

# Telegram Bot  
TELEGRAM_BOT_TOKEN=seu_token_aqui
TELEGRAM_CHAT_ID=seu_chat_id

# Trading
SYMBOL=SOLUSDT
TIMEFRAME=1h
INVESTMENT_AMOUNT=10
```

## Verificação Final

✅ Bot rodando: `pm2 status`  
✅ Logs sem erros: `./logs.sh`  
✅ Telegram respondendo: Envie `/status`  

## Suporte

❌ **Problemas?**
1. `./restart.sh`
2. `./logs.sh` (verificar erros)
3. Verificar `.env` configurado
4. Testar conexão: `ping api.binance.com`

---

**Documentação completa:** [VPS_DEPLOY.md](VPS_DEPLOY.md)