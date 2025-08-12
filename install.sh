#!/bin/bash

# 🚀 Bot Hi-Lo - Instalação Automática VPS
# Script para instalação completa em Ubuntu/Debian

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}"
echo "=================================================="
echo "        🤖 BOT HI-LO - INSTALAÇÃO VPS"
echo "=================================================="
echo -e "${NC}"

# Verificar se é root
if [[ $EUID -eq 0 ]]; then
   echo -e "${RED}❌ Não execute como root. Use um usuário normal com sudo.${NC}"
   exit 1
fi

# Função para log
log() {
    echo -e "${GREEN}✅ $1${NC}"
}

warn() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

error() {
    echo -e "${RED}❌ $1${NC}"
    exit 1
}

# Verificar sistema operacional
if ! grep -q "Ubuntu\|Debian" /etc/os-release; then
    error "Sistema não suportado. Use Ubuntu 20.04+ ou Debian 10+"
fi

log "Iniciando instalação do Bot Hi-Lo..."

# 1. Atualizar sistema
echo -e "${BLUE}📦 Atualizando sistema...${NC}"
sudo apt update && sudo apt upgrade -y
log "Sistema atualizado"

# 2. Instalar dependências básicas
echo -e "${BLUE}📦 Instalando dependências básicas...${NC}"
sudo apt install -y curl wget git build-essential
log "Dependências básicas instaladas"

# 3. Instalar Node.js 18
echo -e "${BLUE}📦 Instalando Node.js 18...${NC}"
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
    sudo apt-get install -y nodejs
    log "Node.js $(node --version) instalado"
else
    log "Node.js $(node --version) já está instalado"
fi

# 4. Instalar PM2
echo -e "${BLUE}📦 Instalando PM2...${NC}"
if ! command -v pm2 &> /dev/null; then
    sudo npm install -g pm2
    log "PM2 instalado"
else
    log "PM2 já está instalado"
fi

# 5. Clonar repositório
echo -e "${BLUE}📥 Clonando repositório...${NC}"
INSTALL_DIR="$HOME/bot-hi-lo"

if [ -d "$INSTALL_DIR" ]; then
    warn "Diretório $INSTALL_DIR já existe. Atualizando..."
    cd "$INSTALL_DIR"
    git pull origin main
else
    git clone https://github.com/intellectusaai/bot-hi-lo.git "$INSTALL_DIR"
    cd "$INSTALL_DIR"
fi
log "Repositório clonado/atualizado"

# 6. Instalar dependências do projeto
echo -e "${BLUE}📦 Instalando dependências do projeto...${NC}"
npm install --production
log "Dependências instaladas"

# 7. Configurar arquivo .env
echo -e "${BLUE}⚙️  Configurando arquivo .env...${NC}"
if [ ! -f ".env" ]; then
    cp .env.example .env
    warn "Arquivo .env criado. CONFIGURE SUAS CHAVES ANTES DE INICIAR!"
    echo
    echo -e "${YELLOW}Edite o arquivo .env com suas configurações:${NC}"
    echo -e "${BLUE}nano $INSTALL_DIR/.env${NC}"
    echo
else
    log "Arquivo .env já existe"
fi

# 8. Configurar PM2
echo -e "${BLUE}⚙️  Configurando PM2...${NC}"

# Criar ecosystem file
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'bot-hi-lo',
    script: 'src/index.js',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production'
    },
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_file: './logs/pm2-combined.log',
    time: true
  }]
};
EOF

log "Ecosystem PM2 configurado"

# 9. Configurar scripts auxiliares
echo -e "${BLUE}📜 Criando scripts auxiliares...${NC}"

# Script de start
cat > start.sh << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
pm2 start ecosystem.config.js
echo "✅ Bot iniciado com sucesso!"
pm2 status
EOF

# Script de stop
cat > stop.sh << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
pm2 stop bot-hi-lo
echo "🛑 Bot parado"
EOF

# Script de restart
cat > restart.sh << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
pm2 restart bot-hi-lo
echo "🔄 Bot reiniciado"
pm2 logs bot-hi-lo --lines 20
EOF

# Script de logs
cat > logs.sh << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
pm2 logs bot-hi-lo
EOF

# Script de status
cat > status.sh << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
echo "📊 Status do Bot:"
pm2 status
echo
echo "📝 Últimas 10 linhas dos logs:"
pm2 logs bot-hi-lo --lines 10
EOF

# Script de atualização
cat > update.sh << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
echo "🔄 Atualizando bot..."
pm2 stop bot-hi-lo
git pull origin main
npm install --production
pm2 start bot-hi-lo
echo "✅ Bot atualizado e reiniciado!"
EOF

chmod +x *.sh
log "Scripts auxiliares criados"

# 10. Configurar firewall básico
echo -e "${BLUE}🔒 Configurando firewall básico...${NC}"
if command -v ufw &> /dev/null; then
    sudo ufw --force enable
    sudo ufw allow ssh
    log "Firewall configurado"
fi

# 11. Configurar auto-startup
echo -e "${BLUE}⚡ Configurando auto-startup...${NC}"
pm2 startup | grep -E '^sudo' | bash
log "Auto-startup configurado"

# 12. Criar cron para monitoramento
echo -e "${BLUE}📊 Configurando monitoramento...${NC}"
cat > monitor.sh << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
if ! pm2 describe bot-hi-lo > /dev/null 2>&1; then
    echo "$(date): Bot parado! Reiniciando..." >> monitor.log
    pm2 start ecosystem.config.js
fi
EOF

chmod +x monitor.sh

# Adicionar ao crontab
(crontab -l 2>/dev/null; echo "*/5 * * * * $INSTALL_DIR/monitor.sh") | crontab -
log "Monitoramento configurado (verifica a cada 5 minutos)"

echo
echo -e "${GREEN}=================================================="
echo "        ✅ INSTALAÇÃO CONCLUÍDA COM SUCESSO!"
echo "==================================================${NC}"
echo
echo -e "${YELLOW}📋 PRÓXIMOS PASSOS:${NC}"
echo
echo -e "${BLUE}1. Configure o arquivo .env:${NC}"
echo "   nano $INSTALL_DIR/.env"
echo
echo -e "${BLUE}2. Inicie o bot:${NC}"
echo "   cd $INSTALL_DIR && ./start.sh"
echo
echo -e "${BLUE}3. Verifique os logs:${NC}"
echo "   ./logs.sh"
echo
echo -e "${BLUE}4. Comandos disponíveis:${NC}"
echo "   ./start.sh    - Iniciar bot"
echo "   ./stop.sh     - Parar bot"  
echo "   ./restart.sh  - Reiniciar bot"
echo "   ./status.sh   - Ver status"
echo "   ./logs.sh     - Ver logs"
echo "   ./update.sh   - Atualizar bot"
echo
echo -e "${YELLOW}⚠️  IMPORTANTE: Configure suas chaves API no arquivo .env antes de iniciar!${NC}"
echo
echo -e "${GREEN}🎉 Bot Hi-Lo pronto para uso!${NC}"