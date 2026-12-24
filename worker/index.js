const ALLOWED_ORIGINS = new Set([
  'https://policlinica1.github.io',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
]);
const MODEL = '@cf/zai-org/glm-4.7-flash';
const requestBuckets = new Map();

function isRateLimited(request) {
  const now = Date.now();
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const current = requestBuckets.get(ip);
  if (!current || now - current.startedAt >= 60_000) {
    requestBuckets.set(ip, { startedAt: now, count: 1 });
    if (requestBuckets.size > 1000) requestBuckets.clear();
    return false;
  }
  current.count += 1;
  return current.count > 10;
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : 'https://policlinica1.github.io',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(origin) }
  });
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (!ALLOWED_ORIGINS.has(origin)) return json({ error: 'Origin not allowed' }, 403, origin);
    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: Boolean(env.AI), service: 'RUNIC.SYS AI', model: MODEL }, 200, origin);
    }
    if (request.method !== 'POST' || url.pathname !== '/api/chat') return json({ error: 'Not found' }, 404, origin);
    if (isRateLimited(request)) return json({ error: 'Слишком много запросов. Подожди минуту и попробуй снова.' }, 429, origin);
    if (!env.AI) return json({ error: 'Workers AI binding is missing' }, 503, origin);

    let body;
    try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400, origin); }
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt || prompt.length > 3000) return json({ error: 'Запрос должен содержать от 1 до 3000 символов' }, 400, origin);

    const pack = body.pack && typeof body.pack === 'object' ? body.pack : {};
    const version = String(pack.version || '1.21.1').slice(0, 20);
    const loader = String(pack.loader || 'neoforge').slice(0, 20);
    const installed = Array.isArray(pack.mods) ? pack.mods.slice(0, 100).map(x => String(x).slice(0, 80)) : [];
    const incompatible = Array.isArray(pack.incompatible) ? pack.incompatible.slice(0, 40).map(x => String(x).slice(0, 80)) : [];

    const system = [
      'Ты — технический ИИ-архитектор сборок Minecraft в RUNIC.SYS. Отвечай на русском, конкретно и честно.',
      'Проектируй сборку по цели пользователя, учитывай версию Minecraft, загрузчик, уже установленные моды и отмеченные несовместимости.',
      'Не выдумывай точные версии файлов, совместимость и зависимости. Каталог Modrinth дополнительно проверит названия.',
      'Не предлагай уже установленные моды. Не утверждай, что мод установлен или проверен, пока это не подтвердил сайт.',
      'В конце ответа выведи блок КАНДИДАТЫ ДЛЯ ДОБАВЛЕНИЯ: каждый реальный мод на отдельной строке строго в формате [MOD: Original English Mod Name].',
      'Предлагай максимум 12 модов. Не добавляй шейдерпаки или модпаки. Если модов не требуется, пропусти блок.',
      'Дай краткий план: назначение сборки, основные подсистемы, оптимизация и возможные риски. Не обещай отсутствие конфликтов.'
    ].join(' ');
    const context = [
      'Профиль: ' + String(pack.profileName || 'Активный профиль').slice(0, 80),
      'Minecraft: ' + version,
      'Загрузчик: ' + loader,
      'Оценка памяти: ' + String(pack.ram || 'неизвестно').slice(0, 30),
      'Установлено: ' + (installed.join(', ') || 'ничего'),
      'Несовместимо в интерфейсе: ' + (incompatible.join(', ') || 'ничего')
    ].join('\n');

    try {
      const result = await env.AI.run(MODEL, {
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: context + '\n\nЦЕЛЬ СБОРКИ:\n' + prompt }
        ],
        max_tokens: 1100,
        temperature: 0.35
      });
      // GLM-4.7-Flash returns an OpenAI-compatible chat completion
      // (choices[0].message.content), while older Workers AI models use
      // the legacy { response } shape. Support both formats.
      const messageContent = result?.choices?.[0]?.message?.content;
      const response = typeof result?.response === 'string'
        ? result.response
        : typeof messageContent === 'string'
          ? messageContent
          : Array.isArray(messageContent)
            ? messageContent.map(part => typeof part?.text === 'string' ? part.text : '').join('')
            : '';
      if (!response.trim()) {
        return json({
          error: 'Модель вернула пустой ответ',
          model: MODEL,
          finishReason: result?.choices?.[0]?.finish_reason || null
        }, 502, origin);
      }
      return json({ response: response.trim(), model: MODEL }, 200, origin);
    } catch (error) {
      return json({ error: 'Ошибка Workers AI: ' + String(error.message || error).slice(0, 180) }, 502, origin);
    }
  }
};
