require('dotenv').config();
const express = require('express');
const path = require('path');
const { handler } = require('./netlify/functions/api');

const app = express();
const PORT = process.env.PORT || 3000;

// ── 中间件 ──────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── CORS ────────────────────────────────────────────────
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ── API 路由 ────────────────────────────────────────────
app.use('/api', async (req, res) => {
  try {
    const event = {
      httpMethod: req.method,
      path: '/.netlify/functions/api' + req.path,
      headers: req.headers,
      body: req.method !== 'GET' && req.method !== 'DELETE' ? JSON.stringify(req.body) : null,
      queryStringParameters: req.query
    };
    const result = await handler(event);
    if (result.headers) {
      Object.entries(result.headers).forEach(([k, v]) => res.setHeader(k, v));
    }
    res.status(result.statusCode).send(result.body);
  } catch (e) {
    console.error('API Error:', e);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

// ── 静态文件 ────────────────────────────────────────────
app.use(express.static(__dirname, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('Content-Type', 'text/html; charset=utf-8');
    else if (filePath.endsWith('.css')) res.setHeader('Content-Type', 'text/css; charset=utf-8');
    else if (filePath.endsWith('.js')) res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  }
}));

// ── SPA 回退 ────────────────────────────────────────────
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── 启动 ────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 Travel Guide running on http://localhost:${PORT}`);
});
