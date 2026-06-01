-- ============================================================
-- 旅行攻略网站 - 数据库初始化 SQL
-- 在 Supabase SQL Editor 中粘贴执行即可
-- ============================================================

-- 1. 用户表
CREATE TABLE IF NOT EXISTS users (
    id          SERIAL PRIMARY KEY,
    email       VARCHAR(255) UNIQUE NOT NULL,
    password    VARCHAR(255) NOT NULL,
    nickname    VARCHAR(50) NOT NULL,
    avatar      VARCHAR(10) DEFAULT '🧑',
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- 2. 收藏表
CREATE TABLE IF NOT EXISTS favorites (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city_name   VARCHAR(100) NOT NULL,
    country     VARCHAR(100) NOT NULL,
    city_slug   VARCHAR(100) NOT NULL,
    city_icon   VARCHAR(10) DEFAULT '🏙️',
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, city_slug)
);

-- 3. 留言表
CREATE TABLE IF NOT EXISTS messages (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    nickname    VARCHAR(50) NOT NULL,
    email       VARCHAR(255),
    location    VARCHAR(100),
    content     VARCHAR(500) NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- 4. 订阅表
CREATE TABLE IF NOT EXISTS subscribers (
    id          SERIAL PRIMARY KEY,
    email       VARCHAR(255) UNIQUE NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_time  ON messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscribers_email ON subscribers(email);
