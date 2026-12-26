const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PORT = process.env.PORT || 3000;
const BASE_DIR = __dirname;
const DB_GAMES_PATH = path.join(BASE_DIR, 'db', 'games.json');
let gamesSource = 'db/games.json';
let supabaseHealthCache = null;
let supabaseHealthCheckedAt = 0;
let supabaseHealthRequest = null;

function loadLocalEnvironment() {
  if (process.env.VERCEL || process.env.NOW_REGION) return;

  for (const fileName of ['.env.local', '.env']) {
    const filePath = path.join(BASE_DIR, fileName);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;

      let value = match[2];
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      process.env[match[1]] = value;
    }
  }
}

loadLocalEnvironment();

function getPublicSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.SUPABASE_ANON_KEY;

  if (!url || !anonKey) return null;

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) return null;
    return { url: parsedUrl.origin, anonKey };
  } catch {
    return null;
  }
}

async function getSupabaseHealth() {
  const config = getPublicSupabaseConfig();
  if (!config) return { configured: false, status: 'not-configured' };
  if (supabaseHealthCache && Date.now() - supabaseHealthCheckedAt < 30000) return supabaseHealthCache;
  if (supabaseHealthRequest) return supabaseHealthRequest;

  supabaseHealthRequest = (async () => {
    let health;
    try {
      const response = await fetch(`${config.url}/rest/v1/games?select=id&limit=1`, {
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${config.anonKey}`,
          Prefer: 'count=exact',
          Range: '0-0'
        },
        signal: AbortSignal.timeout(2500)
      });
      const range = response.headers.get('content-range') || '';
      const count = Number(range.split('/')[1]);

      health = {
        configured: true,
        status: response.ok ? (count === 0 ? 'empty' : 'connected') : 'unavailable',
        items: Number.isFinite(count) ? count : undefined,
        httpStatus: response.ok ? undefined : response.status
      };
    } catch {
      health = { configured: true, status: 'unreachable' };
    }

    supabaseHealthCache = health;
    supabaseHealthCheckedAt = Date.now();
    return health;
  })();

  try {
    return await supabaseHealthRequest;
  } finally {
    supabaseHealthRequest = null;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

function getGamesData() {
  try {
    if (fs.existsSync(DB_GAMES_PATH)) {
      const contents = fs.readFileSync(DB_GAMES_PATH, 'utf8').replace(/^\uFEFF/, '');
      const games = JSON.parse(contents);
      if (!Array.isArray(games) || games.length === 0) {
        throw new Error('Games catalog must be a non-empty JSON array.');
      }
      gamesSource = 'db/games.json';
      return games;
    }
  } catch (error) {
    console.error('Unable to read db/games.json; using the bundled catalog.', error);
  }

  const bundledCatalog = require('./shared/data/games.js').GAMES_CATALOG;
  gamesSource = 'shared/data/games.js';
  return bundledCatalog;
}

async function getSupabaseGamesData() {
  const config = getPublicSupabaseConfig();
  const health = await getSupabaseHealth();
  if (!config || health.status !== 'connected') return null;

  try {
    const requestOptions = {
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`
      },
      signal: AbortSignal.timeout(2500)
    };
    const [gamesResponse, platformsResponse] = await Promise.all([
      fetch(`${config.url}/rest/v1/games?select=id,title,genre,rating,release_year,badge,ps4_size_gb,pc_size_gb,cd_price,online_price,modded_price,cover_path,description`, requestOptions),
      fetch(`${config.url}/rest/v1/game_platforms?select=game_id,platform`, requestOptions)
    ]);

    if (!gamesResponse.ok) throw new Error(`games query returned HTTP ${gamesResponse.status}`);
    if (!platformsResponse.ok) throw new Error(`game_platforms query returned HTTP ${platformsResponse.status}`);

    const [rows, platformRows] = await Promise.all([
      gamesResponse.json(),
      platformsResponse.json()
    ]);
    if (!Array.isArray(rows) || !Array.isArray(platformRows)) {
      throw new Error('Supabase returned an invalid catalog response.');
    }
    if (rows.length === 0) {
      supabaseHealthCache = { ...health, status: 'empty', items: 0 };
      supabaseHealthCheckedAt = Date.now();
      return null;
    }

    const localCatalog = getGamesData();
    const platformsByGame = new Map();
    for (const row of platformRows) {
      if (!row.game_id || !row.platform) continue;
      const platforms = platformsByGame.get(row.game_id) || [];
      platforms.push(String(row.platform).toLowerCase());
      platformsByGame.set(row.game_id, platforms);
    }
    const localGamesById = new Map(localCatalog.map((game, index) => [game.id, { game, index }]));
    const localPlatformsByGame = new Map(localCatalog.map(game => [
      game.id,
      Array.isArray(game.platforms) ? game.platforms : []
    ]));
    const orderedRows = rows.slice().sort((left, right) => {
      const leftIndex = localGamesById.get(left.id)?.index;
      const rightIndex = localGamesById.get(right.id)?.index;
      if (leftIndex !== undefined && rightIndex !== undefined) return leftIndex - rightIndex;
      if (leftIndex !== undefined) return -1;
      if (rightIndex !== undefined) return 1;
      return String(left.title || '').localeCompare(String(right.title || ''));
    });

    return orderedRows.map(row => ({
      id: row.id,
      title: row.title,
      genre: row.genre || 'Action',
      rating: Number(row.rating) || 0,
      year: Number(row.release_year) || 0,
      badge: row.badge || '',
      platforms: platformsByGame.get(row.id) || localPlatformsByGame.get(row.id) || [],
      ps4SizeGB: Number(row.ps4_size_gb) || 0,
      pcSizeGB: Number(row.pc_size_gb) || 0,
      cdPrice: Number(row.cd_price) || 0,
      onlinePrice: Number(row.online_price) || 0,
      moddedPrice: Number(row.modded_price) || 0,
      cover: row.cover_path || '',
      description: row.description || ''
    }));
  } catch (error) {
    console.error('[Supabase] Catalog query failed; using the local catalog.', error);
    supabaseHealthCache = { ...health, status: 'unavailable' };
    supabaseHealthCheckedAt = Date.now();
    return null;
  }
}

const API_BUCKET_CAPACITY = 40;
const API_BUCKET_REFILL_PER_SECOND = 1;
const API_TOKEN_BUCKETS = new Map();
let apiBucketsLastCleanup = 0;

function consumeApiToken(req) {
  const now = Date.now();
  const key = req.socket.remoteAddress || 'unknown';
  const previous = API_TOKEN_BUCKETS.get(key) || { tokens: API_BUCKET_CAPACITY, updatedAt: now };
  const elapsedSeconds = Math.max(0, now - previous.updatedAt) / 1000;
  const tokens = Math.min(API_BUCKET_CAPACITY, previous.tokens + elapsedSeconds * API_BUCKET_REFILL_PER_SECOND);

  if (now - apiBucketsLastCleanup > 60000) {
    for (const [address, bucket] of API_TOKEN_BUCKETS) {
      if (now - bucket.updatedAt > 300000) {
        API_TOKEN_BUCKETS.delete(address);
      }
    }
    apiBucketsLastCleanup = now;
  }

  if (tokens < 1) {
    API_TOKEN_BUCKETS.set(key, { tokens, updatedAt: now });
    return { allowed: false, retryAfter: Math.ceil((1 - tokens) / API_BUCKET_REFILL_PER_SECOND) };
  }

  API_TOKEN_BUCKETS.set(key, { tokens: tokens - 1, updatedAt: now });
  return { allowed: true };
}

const handleRequest = async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let urlPath = decodeURIComponent(parsedUrl.pathname);

  // Set CORS headers for API calls
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && urlPath.startsWith('/api/')) {
    const rateLimit = consumeApiToken(req);
    if (!rateLimit.allowed) {
      res.writeHead(429, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': String(rateLimit.retryAfter)
      });
      res.end(JSON.stringify({ success: false, error: 'Too many requests. Please retry shortly.' }));
      return;
    }
  }

  // --- API REST ENDPOINTS ---
  if (urlPath === '/api/games' || urlPath === '/api/games/') {
    const platform = parsedUrl.searchParams.get('platform');
    const genre = parsedUrl.searchParams.get('genre');
    const search = parsedUrl.searchParams.get('q');
    
    const supabaseGames = await getSupabaseGamesData();
    const games = supabaseGames || getGamesData();
    const source = supabaseGames ? 'supabase' : gamesSource;
    let filteredGames = games;
    if (platform) {
      const requestedPlatform = platform.toLowerCase();
      filteredGames = filteredGames.filter(g => Array.isArray(g.platforms)
        && g.platforms.some(value => String(value).toLowerCase() === requestedPlatform));
    }
    if (genre) {
      filteredGames = filteredGames.filter(g => g.genre && g.genre.toLowerCase().includes(genre.toLowerCase()));
    }
    if (search) {
      const q = search.toLowerCase();
      filteredGames = filteredGames.filter(g => g.title.toLowerCase().includes(q) || (g.description && g.description.toLowerCase().includes(q)));
    }

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ success: true, count: filteredGames.length, source, data: filteredGames }, null, 2));
    return;
  }

  if (urlPath.startsWith('/api/games/')) {
    const gameId = urlPath.replace('/api/games/', '').trim();
    const supabaseGames = await getSupabaseGamesData();
    const games = supabaseGames || getGamesData();
    const found = games.find(g => g.id === gameId);
    if (found) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ success: true, source: supabaseGames ? 'supabase' : gamesSource, data: found }, null, 2));
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ success: false, error: 'Game not found' }, null, 2));
    }
    return;
  }

  if (urlPath === '/api/health') {
    const games = getGamesData();
    const supabase = await getSupabaseHealth();
    const catalogAvailable = games.length > 0;
    const status = !catalogAvailable || (supabase.configured && supabase.status !== 'connected')
      ? 'degraded'
      : 'healthy';
    const catalogItems = supabase.status === 'connected' && Number.isFinite(supabase.items)
      ? supabase.items
      : games.length;
    res.writeHead(catalogAvailable ? 200 : 503, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify({
      status,
      timestamp: new Date().toISOString(),
      dbItems: catalogItems,
      catalog: {
        status: catalogAvailable ? 'connected' : 'unavailable',
        source: supabase.status === 'connected' ? 'supabase' : gamesSource,
        items: catalogItems
      },
      supabase
    }));
    return;
  }

  if (urlPath === '/api/config') {
    const config = getPublicSupabaseConfig();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(config
      ? { configured: true, url: config.url, anonKey: config.anonKey }
      : { configured: false }));
    return;
  }

  // Root & Route aliases
  if (urlPath === '/' || urlPath === '') {
    urlPath = '/home/home.html';
  } else if (urlPath === '/home' || urlPath === '/home/') {
    urlPath = '/home/home.html';
  } else if (urlPath === '/home.css') {
    urlPath = '/home/home.css';
  } else if (urlPath === '/home.js') {
    urlPath = '/home/home.js';
  } else if (urlPath === '/cart.css') {
    urlPath = '/cart/cart.css';
  } else if (urlPath === '/cart.js') {
    urlPath = '/cart/cart.js';
  } else if (urlPath === '/admin.css') {
    urlPath = '/admin/admin.css';
  } else if (urlPath === '/admin.js') {
    urlPath = '/admin/admin.js';
  } else if (urlPath === '/consoles/ps5' || urlPath === '/consoles/ps5/') {
    urlPath = '/consoles/ps5/ps5.html';
  } else if (urlPath === '/consoles/ps4' || urlPath === '/consoles/ps4/') {
    urlPath = '/consoles/ps4/ps4.html';
  } else if (urlPath === '/consoles/ps3' || urlPath === '/consoles/ps3/') {
    urlPath = '/consoles/ps3/ps3.html';
  } else if (urlPath === '/consoles/xbox' || urlPath === '/consoles/xbox/') {
    urlPath = '/consoles/xbox/xbox.html';
  } else if (urlPath === '/disk' || urlPath === '/disk/') {
    urlPath = '/disk/disk.html';
  } else if (urlPath === '/discs-only' || urlPath === '/discs-only/') {
    urlPath = '/discs-only/discs-only.html';
  } else if (urlPath === '/pc-games' || urlPath === '/pc-games/') {
    urlPath = '/pc-games/pc-games.html';
  } else if (urlPath === '/accessories' || urlPath === '/accessories/') {
    urlPath = '/accessories/accessories.html';
  } else if (urlPath === '/wraps' || urlPath === '/wraps/') {
    urlPath = '/wraps/wraps.html';
  } else if (urlPath === '/request-form' || urlPath === '/request-form/') {
    urlPath = '/request-form/request-form.html';
  } else if (urlPath === '/cart' || urlPath === '/cart/') {
    urlPath = '/cart/cart.html';
  } else if (urlPath === '/order-tracking' || urlPath === '/order-tracking/') {
    urlPath = '/order-tracking/order-tracking.html';
  } else if (urlPath === '/how-it-works' || urlPath === '/how-it-works/') {
    urlPath = '/how-it-works/how-it-works.html';
  } else if (urlPath === '/faq' || urlPath === '/faq/') {
    urlPath = '/faq/faq.html';
  } else if (urlPath === '/price-list' || urlPath === '/price-list/') {
    urlPath = '/price-list/price-list.html';
  } else if (urlPath === '/trade-in' || urlPath === '/trade-in/') {
    urlPath = '/trade-in/trade-in.html';
  } else if (urlPath === '/admin' || urlPath === '/admin/') {
    urlPath = '/admin/index.html';
  } else if (urlPath === '/admin/login' || urlPath === '/admin/login/') {
    urlPath = '/admin/login.html';
  }

  let filePath = path.join(BASE_DIR, urlPath);

  // Check if file exists, or if adding .html helps
  if (!fs.existsSync(filePath) && fs.existsSync(filePath + '.html')) {
    filePath = filePath + '.html';
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!DOCTYPE html><html><body style="font-family:sans-serif; background:#080a0f; color:#fff; padding:40px; text-align:center;"><h2>404 Page Not Found</h2><p style="color:#94a3b8;">Requested: ${urlPath}</p><a href="/home/home.html" style="color:#39ff14; font-weight:bold; text-decoration:none; display:inline-block; margin-top:20px; padding:10px 20px; background:#131926; border-radius:8px;">← Go to Legend Games Home</a></body></html>`);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const immutableAsset = /\.(jpg|jpeg|png|webp|svg|ico|woff2?|ttf)$/.test(ext);
    const canCompress = /\.(html|css|js|json|svg)$/.test(ext) && stats.size > 1024;
    const acceptsGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));

    const headers = {
      'Content-Type': contentType,
      'Cache-Control': immutableAsset ? 'public, max-age=31536000, immutable' : 'no-cache'
    };

    if (canCompress && acceptsGzip) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      fs.createReadStream(filePath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
      return;
    }

    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
};

const server = http.createServer(handleRequest);

if (require.main === module || (!process.env.VERCEL && !process.env.NOW_REGION)) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n======================================================`);
    console.log(` LEGEND GAMES DATABASE & SERVER IS LIVE!`);
    console.log(`======================================================`);
    console.log(` Web App:   http://localhost:${PORT}`);
    console.log(` Games API: http://localhost:${PORT}/api/games`);
    console.log(`======================================================\n`);
  });
}

module.exports = handleRequest;
