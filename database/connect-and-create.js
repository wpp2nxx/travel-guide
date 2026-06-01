// 在你的 WSL 终端里执行：
// cd ~/travel-guide && node database/connect-and-create.js

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const sql = fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8');

const pool = new Pool({
  host: 'db.xexrzwiqkxiakdctdjoq.supabase.co',
  port: 5432,
  user: 'postgres',
  database: 'postgres',
  password: '39716810Wp.',
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000
});

async function main() {
  console.log('Connecting to Supabase...');
  await pool.query('SELECT 1');
  console.log('Connected!');
  
  console.log('Creating tables...');
  await pool.query(sql);
  console.log('Tables created!');
  
  const result = await pool.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
  );
  console.log('Tables:', result.rows.map(r => r.table_name).join(', '));
  
  await pool.end();
  console.log('Done!');
}

main().catch(e => {
  console.error('Failed:', e.message);
  pool.end().catch(() => {});
  process.exit(1);
});
