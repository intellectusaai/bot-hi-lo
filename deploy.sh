#!/bin/bash

echo "🚀 Starting deployment..."

# Update code
git pull origin master

# Install dependencies
npm install --production

# Restart PM2 process
pm2 restart odin-bot || pm2 start src/index.js --name odin-bot

echo "✅ Deployment completed!"

# Check status
pm2 status