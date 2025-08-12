# 🚀 Deploy Bot Hi-Lo em VPS

## Pré-requisitos
- VPS com Ubuntu 20.04 ou superior
- Acesso root ou sudo
- Conexão SSH

## 1. Preparação do Servidor

### Conectar ao VPS
```bash
ssh root@SEU_IP_DO_VPS
# ou
ssh usuario@SEU_IP_DO_VPS
```

### Atualizar sistema
```bash
sudo apt update && sudo apt upgrade -y
```

### Instalar Node.js 18+
```bash
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### Verificar instalação
```bash
node --version  # Deve ser v18.x.x
npm --version
```

### Instalar PM2 (Process Manager)
```bash
sudo npm install -g pm2
```

### Instalar Git
```bash
sudo apt install git -y
```

## 2. Deploy do Bot

### Clonar repositório
```bash
cd /opt
sudo git clone https://github.com/intellectusaai/bot-hi-lo.git
cd bot-hi-lo
```

### Configurar permissões
```bash
sudo chown -R $USER:$USER /opt/bot-hi-lo
```

### Instalar dependências
```bash
npm install --production
```

## 3. Configuração

### Criar arquivo .env
```bash
cp .env.example .env
nano .env
```

### Configurar variáveis (.env)
```env
# Binance API
BINANCE_API_KEY=sua_chave_api_binance
BINANCE_SECRET_KEY=sua_secret_key_binance
BINANCE_TESTNET=false

# Telegram Bot
TELEGRAM_BOT_TOKEN=seu_token_telegram
TELEGRAM_CHAT_ID=seu_chat_id

# Trading Config
SYMBOL=SOLUSDT
TIMEFRAME=1h
INVESTMENT_AMOUNT=10

# Estratégia Hi-Lo
HILO_PERIOD=14
STOP_LOSS_PERCENTAGE=2
TAKE_PROFIT_PERCENTAGE=4

# Logs
LOG_LEVEL=info
```

### Testar bot localmente
```bash
node src/index.js
```
*Pressione Ctrl+C para parar*

## 4. Configurar PM2

### Iniciar bot com PM2
```bash
pm2 start src/index.js --name "bot-hi-lo"
```

### Verificar status
```bash
pm2 status
pm2 logs bot-hi-lo
```

### Configurar auto-restart no boot
```bash
pm2 startup
pm2 save
```

### Comandos úteis PM2
```bash
pm2 restart bot-hi-lo    # Reiniciar
pm2 stop bot-hi-lo       # Parar
pm2 delete bot-hi-lo     # Remover
pm2 logs bot-hi-lo       # Ver logs
pm2 monit               # Monitoramento
```

## 5. Configurar Nginx (Opcional - para monitoramento web)

### Instalar Nginx
```bash
sudo apt install nginx -y
```

### Configurar proxy reverso
```bash
sudo nano /etc/nginx/sites-available/bot-hi-lo
```

```nginx
server {
    listen 80;
    server_name SEU_DOMINIO_OU_IP;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/bot-hi-lo /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

## 6. Segurança

### Configurar Firewall
```bash
sudo ufw enable
sudo ufw allow ssh
sudo ufw allow 80    # Se usar Nginx
sudo ufw allow 443   # HTTPS
```

### Criar usuário específico para o bot
```bash
sudo adduser botuser
sudo usermod -aG sudo botuser
sudo chown -R botuser:botuser /opt/bot-hi-lo
```

## 7. Monitoramento

### Script de monitoramento
```bash
nano /opt/bot-hi-lo/monitor.sh
```

```bash
#!/bin/bash
# Verificar se bot está rodando
if ! pm2 describe bot-hi-lo > /dev/null 2>&1; then
    echo "Bot parado! Reiniciando..."
    pm2 start /opt/bot-hi-lo/src/index.js --name "bot-hi-lo"
fi
```

```bash
chmod +x /opt/bot-hi-lo/monitor.sh
```

### Adicionar ao crontab (verificar a cada 5 minutos)
```bash
crontab -e
# Adicionar linha:
*/5 * * * * /opt/bot-hi-lo/monitor.sh
```

## 8. Backup e Atualizações

### Script de backup
```bash
nano /opt/backup-bot.sh
```

```bash
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
mkdir -p /opt/backups
tar -czf /opt/backups/bot-hi-lo_$DATE.tar.gz /opt/bot-hi-lo
# Manter apenas últimos 7 backups
find /opt/backups -name "bot-hi-lo_*.tar.gz" -mtime +7 -delete
```

### Script de atualização
```bash
nano /opt/update-bot.sh
```

```bash
#!/bin/bash
cd /opt/bot-hi-lo
pm2 stop bot-hi-lo
git pull origin main
npm install --production
pm2 start bot-hi-lo
echo "Bot atualizado com sucesso!"
```

```bash
chmod +x /opt/backup-bot.sh /opt/update-bot.sh
```

## 9. Logs e Troubleshooting

### Ver logs em tempo real
```bash
pm2 logs bot-hi-lo --lines 100
tail -f logs/combined.log
```

### Verificar uso de recursos
```bash
pm2 monit
htop
```

### Reiniciar em caso de problemas
```bash
pm2 restart bot-hi-lo
```

## ✅ Verificação Final

1. Bot rodando: `pm2 status`
2. Logs sem erros: `pm2 logs bot-hi-lo`
3. Conexão Binance: Verificar nos logs
4. Bot Telegram: Enviar `/status` no chat

## 🆘 Suporte

Em caso de problemas:
1. Verificar logs: `pm2 logs bot-hi-lo`
2. Verificar configuração: `cat .env`
3. Testar conectividade: `ping api.binance.com`
4. Reiniciar: `pm2 restart bot-hi-lo`