@echo off
title ODIN BOT v3.0 - INSTALACAO SISTEMA CORRIGIDO
color 0A
echo.
echo ===========================================
echo    🔧 ODIN ADVANCED TRADING BOT v3.0
echo    ✨ INSTALACAO SISTEMA CORRIGIDO ✨
echo ===========================================
echo.
echo 📦 Verificando requisitos do sistema...
echo.
node --version
if errorlevel 1 (
    echo ❌ Node.js nao encontrado!
    echo 📥 Instale Node.js ^>= 16.0.0 em: https://nodejs.org
    echo.
    pause
    exit
)

echo.
echo 📦 Verificando npm...
npm --version
echo.
echo 🔧 Instalando dependencias ODIN v3.0...
echo.
echo 📦 DEPENDENCIAS PRINCIPAIS:
echo   • binance-api-node: API Binance Futures
echo   • node-telegram-bot-api: Notificacoes Telegram
echo   • dotenv: Configuracoes seguras
echo   • winston: Sistema de logs avancado
echo   • ws: WebSocket tempo real
echo.
echo 📦 DEPENDENCIAS DESENVOLVIMENTO:
echo   • nodemon: Hot reload desenvolvimento
echo.
cd ..
echo 🔄 Iniciando instalacao...
npm install
echo.
if errorlevel 1 (
    echo ❌ Erro na instalacao! Tentando recuperacao...
    echo.
    echo 🧹 Limpando cache e arquivos temporarios...
    rmdir /s /q node_modules 2>nul
    del package-lock.json 2>nul
    npm cache clean --force
    echo.
    echo 🔄 Reinstalando dependencias...
    npm install
    echo.
    if errorlevel 1 (
        echo ❌ Falha na instalacao!
        echo 🔍 Verifique sua conexao e tente novamente
        pause
        exit
    )
)

echo.
echo ✅ INSTALACAO CONCLUIDA COM SUCESSO!
echo.
echo 🎯 SISTEMA v3.0 CONFIGURADO COM:
echo   ✅ P&L corrigido
echo   ✅ Mensagens Telegram otimizadas
echo   ✅ Precos alvo implementados
echo   ✅ Anti-spam ativado
echo   ✅ Identificacao LONG/SHORT correta
echo.
echo 📋 PROXIMOS PASSOS:
echo   1. ⚙️  Execute CONFIGURAR.bat para verificar .env
echo   2. 🚀 Execute INICIAR_BOT.bat para iniciar
echo   3. 📊 Use scripts\VER_LOGS.bat para monitorar
echo   4. 📈 Use scripts\STATUS_BOT.bat para status
echo.
echo 🎯 ESTRATEGIA SOLANA HI-LO PRONTA PARA OPERAR!
echo 💰 Sistema completamente corrigido e otimizado
echo.
pause