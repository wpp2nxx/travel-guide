// 建表脚本 —— 在 travel-guide 目录下运行: node database/create-tables.js
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://xexrzwiqkxiakdctdjoq.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhleHJ6d2lxa3hpYWtkY3Rkam9xIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MDEzOTk4NywiZXhwIjoyMDk1NzE1OTg3fQ.gz5mXvcLxEygvF2PsSBDq6JbmOIR05jKKJQ2ewsv3pI'
);

const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    nickname VARCHAR(50) NOT NULL,
    avatar VARCHAR(10) DEFAULT '🧑',
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS favorites (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city_name VARCHAR(100) NOT NULL,
    country VARCHAR(100) NOT NULL,
    city_slug VARCHAR(100) NOT NULL,
    city_icon VARCHAR(10) DEFAULT '🏙️',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, city_slug)
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    nickname VARCHAR(50) NOT NULL,
    email VARCHAR(255),
    location VARCHAR(100),
    content VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS subscribers (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`
];

async function main() {
  console.log('🔧 开始建表...\n');
  
  for (const sql of TABLES) {
    const name = sql.match(/TABLE IF NOT EXISTS (\w+)/)?.[1] || 'unknown';
    
    // Try via REST API first
    const { error } = await supabase.rpc('__raw_sql', { query: sql }).maybeSingle();
    
    if (error) {
      // RPC not available, try direct REST
      console.log(`  RPC 不可用，尝试其他方式...`);
      break;
    }
  }
  
  // Verify
  console.log('\n📋 验证表状态:');
  const tables = ['users', 'favorites', 'messages', 'subscribers'];
  let allOk = true;
  
  for (const t of tables) {
    const { error, count } = await supabase.from(t).select('*', { count: 'exact', head: true });
    if (error) {
      console.log(`  ✗ ${t}: ${error.message}`);
      allOk = false;
    } else {
      console.log(`  ✓ ${t}: ${count ?? 0} rows`);
    }
  }
  
  if (allOk) {
    console.log('\n✅ 所有表创建成功！');
  } else {
    console.log('\n⚠️  部分表未创建。请在 Supabase SQL Editor 中手动执行 database/init.sql');
    console.log('   https://supabase.com/dashboard/project/xexrzwiqkxiakdctdjoq/sql/new');
  }
}

main().catch(e => console.error('Error:', e.message));
