const Binance = require('binance-api-node').default;
const WebSocket = require('ws');
const config = require('../config/config');
const logger = require('../utils/logger');

class BinanceService {
  constructor() {
    this.timeOffset = 0;
    this.lastSyncTime = 0;
    
    this.client = Binance({
      apiKey: config.binance.apiKey,
      apiSecret: config.binance.secretKey,
      futures: true,
      getTime: () => this.getSynchronizedTime(),
      recvWindow: 10000
    });
    
    this.isConnected = false;
    this.prices = new Map();
    this.ws = null;
    this.wsConnected = false;
    this.pingInterval = null;
    this.reconnectTimeout = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.priceCallbacks = new Set();
    
    // Symbol information for precision handling
    this.exchangeInfo = null;
    this.symbolInfo = new Map();
    
    // WebSocket endpoints
    this.wsEndpoint = 'wss://fstream.binance.com/ws';
    this.wsEndpointAlt = 'wss://fstream.binance.com:9443/ws';
    this.apiWsEndpoint = 'wss://ws-api.binance.com:443/ws-api/v3';
  }

  async initialize() {
    try {
      // Primeiro sincronizar tempo com servidor Binance
      await this.synchronizeTime();
      
      this.exchangeInfo = await this.client.futuresExchangeInfo();
      
      // Store symbol information for precision handling
      this.exchangeInfo.symbols.forEach(symbol => {
        this.symbolInfo.set(symbol.symbol, {
          quantityPrecision: parseInt(symbol.quantityPrecision),
          pricePrecision: parseInt(symbol.pricePrecision),
          filters: symbol.filters,
          minQty: this.getFilterValue(symbol.filters, 'LOT_SIZE', 'minQty'),
          maxQty: this.getFilterValue(symbol.filters, 'LOT_SIZE', 'maxQty'),
          stepSize: this.getFilterValue(symbol.filters, 'LOT_SIZE', 'stepSize'),
          minNotional: this.getFilterValue(symbol.filters, 'MIN_NOTIONAL', 'notional')
        });
      });
      
      // Configurar alavancagem para o símbolo principal
      await this.setLeverage(config.trading.symbol, config.trading.leverage);
      
      this.isConnected = true;
      logger.info('Binance Futures API connected successfully');
      logger.info(`Time synchronized with Binance server. Offset: ${this.timeOffset}ms`);
      logger.info(`Leverage set to ${config.trading.leverage}x for ${config.trading.symbol}`);
      logger.info(`Loaded ${this.symbolInfo.size} symbol configurations`);
      return true;
    } catch (error) {
      logger.error('Failed to connect to Binance API:', error.message);
      return false;
    }
  }

  async getKlines(symbol, interval = '1m', limit = 100) {
    try {
      const klines = await this.client.futuresCandles({
        symbol,
        interval,
        limit
      });

      return klines.map(kline => ({
        openTime: parseInt(kline.openTime),
        open: parseFloat(kline.open),
        high: parseFloat(kline.high),
        low: parseFloat(kline.low),
        close: parseFloat(kline.close),
        volume: parseFloat(kline.volume),
        closeTime: parseInt(kline.closeTime)
      }));
    } catch (error) {
      logger.error(`Error getting klines for ${symbol}:`, error.message);
      throw error;
    }
  }

  async getAccountInfo() {
    try {
      return await this.client.futuresAccountInfo();
    } catch (error) {
      logger.error('Error getting account info:', error.message);
      throw error;
    }
  }

  async getUsdtBalance() {
    try {
      const account = await this.client.futuresAccountInfo();
      const usdtAsset = account.assets.find(asset => asset.asset === 'USDT');
      return usdtAsset ? parseFloat(usdtAsset.availableBalance) : 0;
    } catch (error) {
      logger.error('Error getting USDT balance:', error.message);
      throw error;
    }
  }

  async getPositions() {
    try {
      const positions = await this.client.futuresPositionRisk();
      return positions.filter(pos => parseFloat(pos.positionAmt) !== 0);
    } catch (error) {
      logger.error('Error getting positions:', error.message);
      throw error;
    }
  }

  async setLeverage(symbol, leverage) {
    try {
      const result = await this.client.futuresLeverage({
        symbol: symbol,
        leverage: leverage
      });
      
      logger.info(`Leverage set successfully for ${symbol}: ${leverage}x`);
      return result;
    } catch (error) {
      logger.error(`Error setting leverage for ${symbol}:`, error.message);
      throw error;
    }
  }

  calculatePositionPnL(position, currentPrice = null) {
    try {
      const entryPrice = parseFloat(position.entryPrice);
      const positionAmt = parseFloat(position.positionAmt);
      const markPrice = currentPrice || parseFloat(position.markPrice);
      
      if (positionAmt === 0) {
        return { pnl: 0, pnlPercent: 0, unrealizedPnl: 0 };
      }
      
      let pnlPercent = 0;
      let unrealizedPnl = parseFloat(position.unRealizedProfit || 0);
      
      if (positionAmt > 0) {
        // Posição LONG
        pnlPercent = ((markPrice - entryPrice) / entryPrice) * 100;
      } else {
        // Posição SHORT  
        pnlPercent = ((entryPrice - markPrice) / entryPrice) * 100;
      }
      
      // Aplicar alavancagem ao percentual
      const leveragedPnlPercent = pnlPercent * config.trading.leverage;
      
      return {
        pnl: pnlPercent,
        pnlPercent: leveragedPnlPercent,
        unrealizedPnl: unrealizedPnl,
        positionSide: positionAmt > 0 ? 'LONG' : 'SHORT',
        entryPrice: entryPrice,
        currentPrice: markPrice,
        positionSize: Math.abs(positionAmt)
      };
    } catch (error) {
      logger.error('Error calculating position P&L:', error.message);
      return { pnl: 0, pnlPercent: 0, unrealizedPnl: 0 };
    }
  }

  async getPositionsWithPnL() {
    try {
      const positions = await this.client.futuresPositionRisk();
      const activePositions = positions.filter(pos => parseFloat(pos.positionAmt) !== 0);
      
      return activePositions.map(position => {
        const pnlData = this.calculatePositionPnL(position);
        return {
          ...position,
          ...pnlData
        };
      });
    } catch (error) {
      logger.error('Error getting positions with P&L:', error.message);
      throw error;
    }
  }

  getFilterValue(filters, filterType, key) {
    const filter = filters.find(f => f.filterType === filterType);
    return filter ? parseFloat(filter[key]) : null;
  }

  formatQuantity(symbol, quantity) {
    const symbolInfo = this.symbolInfo.get(symbol);
    if (!symbolInfo) {
      logger.warn(`Symbol info not found for ${symbol}, using default precision`);
      // Para SOLUSDT, usar precisão de 2 casas decimais
      if (symbol === 'SOLUSDT') {
        return parseFloat(quantity.toFixed(2));
      }
      return parseFloat(quantity.toFixed(3));
    }

    // Apply step size rounding first
    if (symbolInfo.stepSize > 0) {
      const steps = Math.floor(quantity / symbolInfo.stepSize);
      quantity = steps * symbolInfo.stepSize;
    }

    // Apply precision - garantir que não exceda a precisão máxima
    const precision = Math.min(symbolInfo.quantityPrecision, 8); // Limitar a 8 casas decimais máximo
    let formattedQty = parseFloat(quantity.toFixed(precision));

    // Ensure minimum quantity
    if (symbolInfo.minQty && formattedQty < symbolInfo.minQty) {
      logger.warn(`Quantity ${formattedQty} below minimum ${symbolInfo.minQty} for ${symbol}`);
      formattedQty = parseFloat(symbolInfo.minQty.toFixed(precision));
    }

    // Ensure maximum quantity
    if (symbolInfo.maxQty && formattedQty > symbolInfo.maxQty) {
      logger.warn(`Quantity ${formattedQty} above maximum ${symbolInfo.maxQty} for ${symbol}`);
      formattedQty = parseFloat(symbolInfo.maxQty.toFixed(precision));
    }

    // Para SOLUSDT, forçar 2 casas decimais
    if (symbol === 'SOLUSDT' && precision > 2) {
      formattedQty = parseFloat(formattedQty.toFixed(2));
    }

    return formattedQty;
  }

  validateOrder(symbol, quantity, price) {
    const symbolInfo = this.symbolInfo.get(symbol);
    if (!symbolInfo) {
      return { valid: false, reason: `Symbol info not found for ${symbol}` };
    }

    const formattedQty = this.formatQuantity(symbol, quantity);
    const notionalValue = formattedQty * price;

    // Check minimum notional - Binance futures requer mínimo de $5
    const minNotional = Math.max(symbolInfo.minNotional || 5, 5);
    
    if (notionalValue < minNotional) {
      // Calcular quantidade mínima necessária para atender o valor mínimo
      const bufferMultiplier = 1.02; // 2% de buffer para garantir que passa
      const requiredQty = (minNotional * bufferMultiplier) / price;
      const suggestedQty = this.formatQuantity(symbol, requiredQty);
      
      // Verificar se a quantidade sugerida ainda atende o mínimo
      const suggestedNotional = suggestedQty * price;
      
      if (suggestedNotional < minNotional) {
        // Se ainda não atende, aumentar um pouco mais
        const finalQty = this.formatQuantity(symbol, (minNotional * 1.05) / price);
        return { 
          valid: false, 
          reason: `Order notional $${notionalValue.toFixed(2)} below minimum $${minNotional} for ${symbol}`,
          suggestedQty: finalQty
        };
      }
      
      return { 
        valid: false, 
        reason: `Order notional $${notionalValue.toFixed(2)} below minimum $${minNotional} for ${symbol}`,
        suggestedQty: suggestedQty
      };
    }

    // Validar se a quantidade está dentro dos limites
    if (symbolInfo.minQty && formattedQty < symbolInfo.minQty) {
      return {
        valid: false,
        reason: `Quantity ${formattedQty} below minimum ${symbolInfo.minQty} for ${symbol}`,
        suggestedQty: symbolInfo.minQty
      };
    }

    return { valid: true, formattedQty };
  }

  async placeFuturesOrder(params) {
    try {
      // Format quantity with proper precision
      if (params.quantity) {
        const currentPrice = await this.getCurrentPrice(params.symbol);
        const validation = this.validateOrder(params.symbol, parseFloat(params.quantity), currentPrice);
        
        if (!validation.valid) {
          if (validation.suggestedQty && validation.suggestedQty > 0) {
            logger.info(`Using suggested quantity: ${validation.suggestedQty} instead of ${params.quantity} - ${validation.reason}`);
            params.quantity = validation.suggestedQty.toString();
          } else {
            logger.error(`Order validation failed: ${validation.reason}`);
            throw new Error(validation.reason);
          }
        } else {
          params.quantity = validation.formattedQty.toString();
        }

        // Final validation check
        const finalNotional = parseFloat(params.quantity) * currentPrice;
        if (finalNotional < 5) {
          const minQty = this.formatQuantity(params.symbol, 5.1 / currentPrice); // Slightly above $5
          logger.info(`Final notional check: ${finalNotional.toFixed(2)} < $5, adjusting quantity to ${minQty}`);
          params.quantity = minQty.toString();
        }
      }

      const order = await this.client.futuresOrder(params);
      logger.info(`Order placed: ${order.orderId}`, order);
      return order;
    } catch (error) {
      logger.error('Error placing futures order:', error.message);
      throw error;
    }
  }

  async closePosition(symbol, side) {
    try {
      const positions = await this.getPositions();
      const position = positions.find(p => p.symbol === symbol);
      
      if (!position || parseFloat(position.positionAmt) === 0) {
        logger.info(`No open position for ${symbol}`);
        return null;
      }

      const quantity = Math.abs(parseFloat(position.positionAmt));
      const orderSide = parseFloat(position.positionAmt) > 0 ? 'SELL' : 'BUY';
      
      // Format quantity properly
      const formattedQuantity = this.formatQuantity(symbol, quantity);

      return await this.placeFuturesOrder({
        symbol,
        side: orderSide,
        type: 'MARKET',
        quantity: formattedQuantity.toString(),
        reduceOnly: true
      });
    } catch (error) {
      logger.error(`Error closing position for ${symbol}:`, error.message);
      throw error;
    }
  }

  connectWebSocket(useAlternativePort = false) {
    const endpoint = useAlternativePort ? this.wsEndpointAlt : this.wsEndpoint;
    
    if (this.ws) {
      this.ws.close();
    }

    this.ws = new WebSocket(endpoint);
    
    this.ws.on('open', () => {
      logger.info(`WebSocket connected to ${endpoint}`);
      this.wsConnected = true;
      this.reconnectAttempts = 0;
      
      this.pingInterval = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.ping();
        }
      }, 20000);
    });

    this.ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleWebSocketMessage(message);
      } catch (error) {
        logger.error('Error parsing WebSocket message:', error.message);
      }
    });

    this.ws.on('ping', (data) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.pong(data);
      }
    });

    this.ws.on('pong', () => {
      logger.debug('Received pong from WebSocket server');
    });

    this.ws.on('error', (error) => {
      logger.error('WebSocket error:', error.message);
      this.wsConnected = false;
    });

    this.ws.on('close', (code, reason) => {
      logger.warn(`WebSocket closed: ${code} - ${reason}`);
      this.wsConnected = false;
      
      if (this.pingInterval) {
        clearInterval(this.pingInterval);
        this.pingInterval = null;
      }
      
      this.handleReconnection(useAlternativePort);
    });
  }

  handleReconnection(useAlternativePort, symbol = null, callback = null) {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
      
      logger.info(`Attempting to reconnect WebSocket in ${delay}ms (attempt ${this.reconnectAttempts})`);
      
      this.reconnectTimeout = setTimeout(() => {
        if (symbol && callback) {
          // Reconectar stream de preços
          this.startPriceStream(symbol, callback);
        } else {
          // Reconectar WebSocket genérico
          if (this.reconnectAttempts === 3 && !useAlternativePort) {
            logger.info('Trying alternative port 9443');
            this.connectWebSocket(true);
          } else {
            this.connectWebSocket(useAlternativePort);
          }
        }
      }, delay);
    } else {
      logger.error('Max reconnection attempts reached. WebSocket connection failed.');
    }
  }

  handleWebSocketMessage(message) {
    // Para streams individuais (sem wrapper)
    if (message.e && message.s) {
      if (message.e === 'kline') {
        const kline = message.k;
        if (kline && kline.x) { // Kline is closed
          const priceData = {
            symbol: kline.s,
            openTime: parseInt(kline.t),
            closeTime: parseInt(kline.T),
            open: parseFloat(kline.o),
            high: parseFloat(kline.h),
            low: parseFloat(kline.l),
            close: parseFloat(kline.c),
            volume: parseFloat(kline.v)
          };
          
          this.prices.set(kline.s, priceData);
          this.notifyPriceCallbacks(priceData);
        }
      } else if (message.e === '24hrTicker') {
        const tickerData = {
          symbol: message.s,
          price: parseFloat(message.c),
          priceChange: parseFloat(message.P),
          timestamp: parseInt(message.E)
        };
        
        this.notifyPriceCallbacks(tickerData);
      }
    }
    // Para combined streams (com wrapper)
    else if (message.stream && message.data) {
      const streamData = message.data;
      
      if (message.stream.includes('@kline_1m')) {
        const kline = streamData.k;
        if (kline && kline.x) { // Kline is closed
          const priceData = {
            symbol: kline.s,
            openTime: parseInt(kline.t),
            closeTime: parseInt(kline.T),
            open: parseFloat(kline.o),
            high: parseFloat(kline.h),
            low: parseFloat(kline.l),
            close: parseFloat(kline.c),
            volume: parseFloat(kline.v)
          };
          
          this.prices.set(kline.s, priceData);
          this.notifyPriceCallbacks(priceData);
        }
      } else if (message.stream.includes('@ticker')) {
        const tickerData = {
          symbol: streamData.s,
          price: parseFloat(streamData.c),
          priceChange: parseFloat(streamData.P),
          timestamp: parseInt(streamData.E)
        };
        
        this.notifyPriceCallbacks(tickerData);
      }
    }
  }

  notifyPriceCallbacks(data) {
    this.priceCallbacks.forEach(callback => {
      try {
        callback(data);
      } catch (error) {
        logger.error('Error in price callback:', error.message);
      }
    });
  }

  subscribeToKlineStream(symbol) {
    if (!this.wsConnected) {
      logger.warn('WebSocket not connected, cannot subscribe to kline stream');
      return false;
    }

    const streamName = `${symbol.toLowerCase()}@kline_1m`;
    const subscribeMessage = {
      method: 'SUBSCRIBE',
      params: [streamName],
      id: Date.now()
    };

    try {
      this.ws.send(JSON.stringify(subscribeMessage));
      logger.info(`Subscribed to kline stream: ${streamName}`);
      return true;
    } catch (error) {
      logger.error('Error subscribing to kline stream:', error.message);
      return false;
    }
  }

  subscribeToTickerStream(symbol) {
    if (!this.wsConnected) {
      logger.warn('WebSocket not connected, cannot subscribe to ticker stream');
      return false;
    }

    const streamName = `${symbol.toLowerCase()}@ticker`;
    const subscribeMessage = {
      method: 'SUBSCRIBE',
      params: [streamName],
      id: Date.now()
    };

    try {
      this.ws.send(JSON.stringify(subscribeMessage));
      logger.info(`Subscribed to ticker stream: ${streamName}`);
      return true;
    } catch (error) {
      logger.error('Error subscribing to ticker stream:', error.message);
      return false;
    }
  }

  addPriceCallback(callback) {
    this.priceCallbacks.add(callback);
  }

  removePriceCallback(callback) {
    this.priceCallbacks.delete(callback);
  }

  getLatestPrice(symbol) {
    return this.prices.get(symbol);
  }

  async getCurrentPrice(symbol) {
    // Try to get from cached prices first
    const cachedPrice = this.prices.get(symbol);
    if (cachedPrice && cachedPrice.price) {
      return cachedPrice.price;
    }
    
    if (cachedPrice && cachedPrice.close) {
      return cachedPrice.close;
    }

    // Fallback to API call
    try {
      const ticker = await this.client.futuresPrices({ symbol });
      return parseFloat(ticker[symbol]);
    } catch (error) {
      logger.error(`Error getting current price for ${symbol}:`, error.message);
      throw error;
    }
  }

  startPriceStream(symbol, callback) {
    try {
      this.addPriceCallback(callback);
      
      // Conectar diretamente ao stream do símbolo
      const streamUrl = `${this.wsEndpoint}/${symbol.toLowerCase()}@kline_1m`;
      
      if (this.ws) {
        this.ws.close();
      }

      this.ws = new WebSocket(streamUrl);
      
      this.ws.on('open', () => {
        logger.info(`WebSocket connected to ${streamUrl}`);
        this.wsConnected = true;
        this.reconnectAttempts = 0;
        
        // Setup ping interval
        this.pingInterval = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.ping();
          }
        }, 20000);
      });

      this.ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleWebSocketMessage(message);
        } catch (error) {
          logger.error('Error parsing WebSocket message:', error.message);
        }
      });

      this.ws.on('ping', (data) => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.pong(data);
        }
      });

      this.ws.on('error', (error) => {
        logger.error('WebSocket error:', error.message);
        this.wsConnected = false;
      });

      this.ws.on('close', (code, reason) => {
        logger.warn(`WebSocket closed: ${code} - ${reason}`);
        this.wsConnected = false;
        
        if (this.pingInterval) {
          clearInterval(this.pingInterval);
          this.pingInterval = null;
        }
        
        this.handleReconnection(false, symbol, callback);
      });
      
      logger.info(`Started price stream for ${symbol}`);
    } catch (error) {
      logger.error(`Error starting price stream for ${symbol}:`, error.message);
    }
  }

  stopWebSocket() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    
    this.wsConnected = false;
    this.priceCallbacks.clear();
    logger.info('WebSocket connection closed');
  }

  async synchronizeTime() {
    try {
      const startTime = Date.now();
      const serverTimeResponse = await this.client.time();
      const endTime = Date.now();
      
      // O serverTime pode vir como número ou objeto com propriedade serverTime
      const serverTime = typeof serverTimeResponse === 'number' ? 
                        serverTimeResponse : 
                        serverTimeResponse.serverTime;
      
      if (!serverTime) {
        logger.error('Invalid server time response:', serverTimeResponse);
        this.timeOffset = 0;
        return false;
      }
      
      // Calcular o tempo de round-trip e ajustar
      const roundTripTime = endTime - startTime;
      const adjustedServerTime = serverTime + (roundTripTime / 2);
      
      // Calcular offset
      this.timeOffset = adjustedServerTime - endTime;
      this.lastSyncTime = endTime;
      
      logger.info(`Time synchronized with Binance server:`);
      logger.info(`- Local time: ${endTime}`);
      logger.info(`- Server time: ${serverTime}`);
      logger.info(`- Round trip: ${roundTripTime}ms`);
      logger.info(`- Time offset: ${this.timeOffset}ms`);
      
      return true;
    } catch (error) {
      logger.error('Failed to synchronize time with Binance server:', error.message);
      this.timeOffset = 0;
      return false;
    }
  }

  getSynchronizedTime() {
    const currentTime = Date.now();
    
    // Re-sincronizar a cada 30 minutos
    if (currentTime - this.lastSyncTime > 30 * 60 * 1000) {
      this.synchronizeTime().catch(error => {
        logger.error('Auto time sync failed:', error.message);
      });
    }
    
    const synchronizedTime = currentTime + (this.timeOffset || 0);
    
    // Verificar se o timestamp é válido
    if (isNaN(synchronizedTime) || synchronizedTime <= 0) {
      logger.warn('Invalid synchronized time, using local time');
      return currentTime;
    }
    
    // Retornar como número inteiro (Binance requer timestamp em milissegundos inteiros)
    return Math.floor(synchronizedTime);
  }
}

module.exports = BinanceService;