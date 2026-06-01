const { createHash, scryptSync, randomBytes, timingSafeEqual } = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const jwt = require('jsonwebtoken');

// ── Supabase 客户端（service_role，绕过 RLS）────────────────
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// ── 密码哈希 ──────────────────────────────────────────────
function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const test = scryptSync(password, salt, 64).toString('hex');
  return timingSafeEqual(Buffer.from(hash), Buffer.from(test));
}

// ── JWT 工具 ──────────────────────────────────────────────
const JWT_SECRET = process.env.JWT_SECRET || 'travel-guide-default-secret';

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

function verifyToken(token) {
  try { return jwt.verify(token, JWT_SECRET); } catch { return null; }
}

// ── 工具函数 ──────────────────────────────────────────────
function parseJSON(str) { try { return JSON.parse(str); } catch { return null; } }

function json(status, data) {
  return { statusCode: status, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
}

function err(status, msg) { return [status, msg]; }

// ── 路由处理 ──────────────────────────────────────────────

async function handleRegister(body) {
  const { email, password, nickname } = body;
  if (!email || !password || !nickname) throw err(400, '缺少必填字段：email, password, nickname');
  if (password.length < 6) throw err(400, '密码至少 6 位');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err(400, '邮箱格式不正确');

  const { data: exists } = await supabase.from('users').select('id').eq('email', email).maybeSingle();
  if (exists) throw err(409, '该邮箱已被注册');

  const hashed = hashPassword(password);
  const { data: user, error } = await supabase.from('users')
    .insert({ email, password: hashed, nickname })
    .select('id, email, nickname, avatar, created_at').single();

  if (error) throw err(500, '注册失败');
  const token = signToken(user);
  return json(201, { user, token });
}

async function handleLogin(body) {
  const { email, password } = body;
  if (!email || !password) throw err(400, '请输入邮箱和密码');

  const { data: user } = await supabase.from('users').select('*').eq('email', email).maybeSingle();
  if (!user) throw err(401, '邮箱或密码错误');
  if (!verifyPassword(password, user.password)) throw err(401, '邮箱或密码错误');

  const token = signToken(user);
  return json(200, {
    user: { id: user.id, email: user.email, nickname: user.nickname, avatar: user.avatar, created_at: user.created_at },
    token
  });
}

async function handleMe(userId) {
  const { data: user } = await supabase.from('users')
    .select('id, email, nickname, avatar, created_at').eq('id', userId).maybeSingle();
  if (!user) throw err(404, '用户不存在');
  return json(200, { user });
}

async function handleGetFavorites(userId) {
  const { data: favorites } = await supabase.from('favorites')
    .select('*').eq('user_id', userId).order('created_at', { ascending: false });
  return json(200, { favorites: favorites || [] });
}

async function handleAddFavorite(userId, body) {
  const { city_name, country, city_slug, city_icon } = body;
  if (!city_name || !country || !city_slug) throw err(400, '缺少必填字段');

  const { data: fav, error } = await supabase.from('favorites')
    .upsert({ user_id: userId, city_name, country, city_slug, city_icon: city_icon || '🏙️' },
            { onConflict: 'user_id, city_slug' })
    .select().single();

  if (error) throw err(409, '已收藏');
  return json(201, { favorite: fav });
}

async function handleDeleteFavorite(userId, favId) {
  const { data: fav, error } = await supabase.from('favorites')
    .delete().eq('id', favId).eq('user_id', userId).select().maybeSingle();

  if (!fav) throw err(404, '收藏不存在');
  return json(200, { deleted: true });
}

async function handleGetMessages() {
  const { data: messages } = await supabase.from('messages')
    .select('*, users!messages_user_id_fkey(nickname, avatar)')
    .order('created_at', { ascending: false }).limit(100);

  return json(200, {
    messages: (messages || []).map(m => ({
      ...m,
      user_nickname: m.users?.nickname || null,
      user_avatar: m.users?.avatar || null,
      users: undefined
    }))
  });
}

async function handlePostMessage(userId, body) {
  const { nickname, email, location, content } = body;
  if (!nickname || !content) throw err(400, '昵称和内容不能为空');
  if (content.length > 500) throw err(400, '内容不能超过 500 字');

  const { data: msg, error } = await supabase.from('messages')
    .insert({ user_id: userId || null, nickname, email: email || null, location: location || null, content })
    .select().single();

  if (error) throw err(500, '留言失败');
  return json(201, { message: msg });
}

async function handleSubscribe(body) {
  const { email } = body;
  if (!email) throw err(400, '请输入邮箱');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err(400, '邮箱格式不正确');

  const { data, error } = await supabase.from('subscribers').upsert({ email }, { onConflict: 'email' }).select().maybeSingle();
  if (error) throw err(500, '订阅失败');
  return json(201, { subscribed: true, ...(data ? {} : { message: '已经订阅过了' }) });
}

// ── 主入口 ────────────────────────────────────────────────
exports.handler = async (event) => {
  const h = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: h, body: '' };

  try {
    const path = event.path.replace('/.netlify/functions/api', '') || '/';
    const method = event.httpMethod;
    const body = event.body ? parseJSON(event.body) : {};
    const hdrs = event.headers || {};
    const auth = hdrs.authorization || '';
    const token = auth.replace('Bearer ', '');
    const decoded = verifyToken(token);

    // 认证路由
    if (path === '/auth/register' && method === 'POST') return await handleRegister(body);
    if (path === '/auth/login'    && method === 'POST') return await handleLogin(body);
    if (path === '/auth/me'       && method === 'GET') {
      if (!decoded) return json(401, { error: '请先登录' });
      return await handleMe(decoded.id);
    }

    // 收藏（需登录）
    if (path === '/favorites'      && method === 'GET')    { if (!decoded) return json(401, { error: '请先登录' }); return await handleGetFavorites(decoded.id); }
    if (path === '/favorites'      && method === 'POST')   { if (!decoded) return json(401, { error: '请先登录' }); return await handleAddFavorite(decoded.id, body); }
    if (path.startsWith('/favorites/') && method === 'DELETE') { if (!decoded) return json(401, { error: '请先登录' }); return await handleDeleteFavorite(decoded.id, parseInt(path.split('/').pop())); }

    // 留言（公开读，可选登录写）
    if (path === '/messages' && method === 'GET')  return await handleGetMessages();
    if (path === '/messages' && method === 'POST') return await handlePostMessage(decoded ? decoded.id : null, body);

    // 订阅
    if (path === '/subscribe' && method === 'POST') return await handleSubscribe(body);

    return json(404, { error: 'Not found' });

  } catch (e) {
    if (Array.isArray(e)) return json(e[0], { error: e[1] });
    console.error('API Error:', e);
    return json(500, { error: '服务器内部错误' });
  }
};
