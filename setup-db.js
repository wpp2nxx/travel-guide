#!/usr/bin/env node
// 建表脚本 —— 在你自己的 WSL 终端里跑: node setup-db.js
const https = require('https');

const CONFIG = {
  host: 'xexrzwiqkxiakdctdjoq.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhleHJ6d2lxa3hpYWtkY3Rkam9xIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MDEzOTk4NywiZXhwIjoyMDk1NzE1OTg3fQ.gz5mXvcLxEygvF2PsSBDq6JbmOIR05jKKJQ2ewsv3pI'
};

function api(method, path, body) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: CONFIG.host, port: 443, path, method,
      headers: {
        'Content-Type': 'application/json',
        'apikey': CONFIG.key,
        'Authorization': 'Bearer ' + CONFIG.key,
        'Prefer': 'return=minimal'
      }
    };
    const req = https.request(opts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function execSQL(sql) {
  // Try the SQL endpoint
  const r = await api('POST', '/api/sql', { query: sql });
  return r;
}

async function main() {
  console.log('🔧 Creating tables via Supabase API...\n');

  const sqls = [
    `CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, email VARCHAR(255) UNIQUE NOT NULL, password VARCHAR(255) NOT NULL, nickname VARCHAR(50) NOT NULL, avatar VARCHAR(10) DEFAULT '🧑', created_at TIMESTAMPTZ DEFAULT NOW())`,
    `CREATE TABLE IF NOT EXISTS favorites (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, city_name VARCHAR(100) NOT NULL, country VARCHAR(100) NOT NULL, city_slug VARCHAR(100) NOT NULL, city_icon VARCHAR(10) DEFAULT '🏙️', created_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE(user_id, city_slug))`,
    `CREATE TABLE IF NOT EXISTS messages (id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, nickname VARCHAR(50) NOT NULL, email VARCHAR(255), location VARCHAR(100), content VARCHAR(500) NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW())`,
    `CREATE TABLE IF NOT EXISTS subscribers (id SERIAL PRIMARY KEY, email VARCHAR(255) UNIQUE NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW())`
  ];

  for (const sql of sqls) {
    const name = sql.match(/TABLE IF NOT EXISTS (\w+)/)[1];
    const r = await execSQL(sql);
    if (r.status === 200 || r.status === 201) {
      console.log(`  ✓ ${name}`);
    } else {
      console.log(`  ✗ ${name}: ${r.status} ${JSON.stringify(r.body).substring(0, 100)}`);
    }
  }

  // Verify via REST
  console.log('\n📋 Verifying...');
  const tables = ['users', 'favorites', 'messages', 'subscribers'];
  for (const t of tables) {
    const r = await api('GET', `/rest/v1/${t}?select=count`, null);
    if (r.status === 200) {
      console.log(`  ✓ ${t}`);
    } else {
      console.log(`  ✗ ${t}: ${JSON.stringify(r.body).substring(0, 80)}`);
    }
  }
}

main().catch(e => console.error('Error:', e.message));
