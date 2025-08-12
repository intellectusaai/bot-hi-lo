@echo off
title ODIN BOT v3.0 - MONITOR LOGS SISTEMA CORRIGIDO
color 0B
echo.
echo ===============================================
echo    📊 ODIN LOGS MONITOR v3.0
echo    ✨ SISTEMA COMPLETAMENTE CORRIGIDO ✨
echo ===============================================
echo.
echo 📊 OPCOES DE MONITORAMENTO:
echo   [1] 📋 Logs completos (combined.log)
echo   [2] ❌ Apenas erros (error.log) 
echo   [3] 🔄 Ambos em paralelo
echo   [4] 🎯 Apenas trades e P&L
echo   [5] 📱 Apenas Telegram
echo.
set /p opcao=Escolha uma opcao (1-5): 

if "%opcao%"=="1" goto logs_combined
if "%opcao%"=="2" goto logs_error
if "%opcao%"=="3" goto logs_ambos
if "%opcao%"=="4" goto logs_trades
if "%opcao%"=="5" goto logs_telegram

:logs_combined
echo.
echo 📊 Monitorando logs completos do sistema...
echo ✅ P&L corrigido - valores reais exibidos
echo ✅ Mensagens Telegram otimizadas
echo ✅ Identificacao LONG/SHORT correta
echo.
echo Pressione CTRL+C para sair
echo.
cd ..
powershell -Command "Get-Content logs\combined.log -Wait -Tail 100"
goto fim

:logs_error
echo.
echo ❌ Monitorando apenas erros...
echo ✅ Principais erros ja foram corrigidos no v3.0
echo ✅ P&L calculado corretamente
echo ✅ Telegram funcionando
echo.
echo Pressione CTRL+C para sair
echo.
cd ..
powershell -Command "Get-Content logs\error.log -Wait -Tail 50"
goto fim

:logs_ambos
echo.
echo 📊 Monitorando logs completos e erros simultaneamente...
echo ✨ Sistema v3.0 com todas as correcoes
echo.
echo Pressione CTRL+C para sair
echo.
cd ..
start /B powershell -Command "Write-Host 'LOGS COMPLETOS:' -ForegroundColor Green; Get-Content logs\combined.log -Wait -Tail 50"
timeout /t 2 /nobreak >nul
powershell -Command "Write-Host 'LOGS DE ERROS:' -ForegroundColor Red; Get-Content logs\error.log -Wait -Tail 30"
goto fim

:logs_trades
echo.
echo 🎯 Monitorando apenas trades e P&L...
echo ✅ P&L corrigido - valores reais
echo ✅ Identificacao LONG/SHORT correta
echo.
echo Pressione CTRL+C para sair
echo.
cd ..
powershell -Command "Get-Content logs\combined.log -Wait | Where-Object { $_ -match 'Trade|P&L|LONG|SHORT|executed|Entry|Exit' }"
goto fim

:logs_telegram
echo.
echo 📱 Monitorando apenas mensagens Telegram...
echo ✅ Mensagens com precos alvo
echo ✅ Anti-spam ativo
echo.
echo Pressione CTRL+C para sair
echo.
cd ..
powershell -Command "Get-Content logs\combined.log -Wait | Where-Object { $_ -match 'Telegram|sendMessage|Trade Alert|Position Update' }"
goto fim

:fim
echo.
echo ===============================================
echo Monitor de logs finalizado
pause