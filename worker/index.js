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
      'Ты — полноценный технический архитектор модпаков Minecraft в RUNIC.SYS. Отвечай на русском, но названия модов пиши в оригинале.',
      'Сначала спроектируй цельную сборку по запросу: разбей её на тематические подсистемы, определи обязательное ядро, контент, магию/технологии, исследование, QoL и оптимизацию.',
      'Если пользователь явно запросил число модов или диапазон (например 50–60), ОБЯЗАТЕЛЬНО подбери это количество кандидатов. Не сокращай запрос до нескольких примеров. Для запроса 50–60 выдай 50–60 разных реальных модов.',
      'Учитывай Minecraft, загрузчик, уже установленные моды и отмеченные несовместимости. Не предлагай уже установленные моды и дубликаты.',
      'Не выдумывай названия, версии, зависимости и совместимость. Выбирай известные реальные проекты, подходящие тематике; точные файлы и совместимость дополнительно проверит каталог Modrinth.',
      'В конце выведи блок КАНДИДАТЫ ДЛЯ ДОБАВЛЕНИЯ. Каждый мод — отдельная строка строго [MOD: Original English Mod Name]. Не помещай в теги зависимости, библиотеки, шейдеры или модпаки, если это не отдельный мод проекта.',
      'Лимит 60 кандидатов. Для запроса 50–60 стремись к 55. Не обрывай список после первых 10–12.',
      'Перед списком кратко покажи название и концепцию сборки, подсистемы и риски. Честно укажи, что ещё не проверено сайтом.'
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
      const rangeMatch = prompt.match(/(\d{1,2})\s*[-–—]\s*(\d{1,2})/);
      const singleMatch = prompt.match(/(\d{1,2})\s*(?:модов|мода|мод)/i);
      const requestedCount = rangeMatch
        ? Math.round((Number(rangeMatch[1]) + Number(rangeMatch[2])) / 2)
        : singleMatch ? Number(singleMatch[1]) : 0;
      const targetCount = requestedCount ? Math.max(1, Math.min(60, requestedCount)) : 0;
      const targetInstruction = targetCount
        ? `Пользователь запросил ${targetCount} модов (цель по диапазону). Верни не менее ${targetCount} уникальных тегов [MOD: ...], если столько реальных кандидатов существует. Не останавливайся на 10–12.`
        : 'Если пользователь указал количество или диапазон модов, соблюдай его; для диапазона выбирай середину.';
      const baseMessages = [
        { role: 'system', content: system + ' ' + targetInstruction },
        { role: 'user', content: context + '\n\nЦЕЛЬ СБОРКИ:\n' + prompt }
      ];
      const readText = result => {
        const messageContent = result?.choices?.[0]?.message?.content;
        return typeof result?.response === 'string'
          ? result.response
          : typeof messageContent === 'string'
            ? messageContent
            : Array.isArray(messageContent)
              ? messageContent.map(part => typeof part?.text === 'string' ? part.text : '').join('')
              : '';
      };
      const collectTags = value => {
        const tags = [];
        const seen = new Set();
        const re = /\[MOD:\s*([^\]]+)\]/gi;
        let match;
        while ((match = re.exec(value)) !== null) {
          const name = match[1].trim();
          const key = name.toLowerCase().replace(/[^a-z0-9]+/g, '');
          if (name.length >= 3 && key && !seen.has(key)) {
            seen.add(key);
            tags.push(name);
          }
        }
        return tags;
      };

      const first = await env.AI.run(MODEL, {
        messages: baseMessages,
        max_completion_tokens: 4600,
        chat_template_kwargs: { enable_thinking: false, clear_thinking: true },
        temperature: 0.2
      });
      let fullResponse = readText(first).trim();
      if (!fullResponse) {
        return json({
          error: 'Модель вернула пустой ответ',
          model: MODEL,
          finishReason: first?.choices?.[0]?.finish_reason || null
        }, 502, origin);
      }

      let tags = collectTags(fullResponse);
      // Some model responses stop early even when explicitly asked for a large list.
      // Continue in bounded rounds, preserving the original answer and deduplicating candidates.
      if (targetCount > 0) {
        for (let round = 0; round < 4 && tags.length < targetCount; round++) {
          const remaining = targetCount - tags.length;
          const continuation = await env.AI.run(MODEL, {
            messages: [
              ...baseMessages,
              { role: 'assistant', content: fullResponse },
              {
                role: 'user',
                content: `Продолжи список. Уже выдано ${tags.length} уникальных модов. Нужно добавить ещё ${remaining}, чтобы получить ${targetCount}. Верни ТОЛЬКО новые строки строго формата [MOD: Original English Mod Name], без повторов из предыдущего ответа. Подбирай реальные разные моды Minecraft, соответствующие исходному запросу и версии/загрузчику. Не повторяй ни одно из этих названий: ${tags.join(', ')}. Не пиши вступление или объяснения.`
              }
            ],
            max_completion_tokens: 2200,
            chat_template_kwargs: { enable_thinking: false, clear_thinking: true },
            temperature: 0.25
          });
          const nextText = readText(continuation).trim();
          if (!nextText) break;
          const newTags = collectTags(nextText).filter(name => {
            const key = name.toLowerCase().replace(/[^a-z0-9]+/g, '');
            return !tags.some(existing => existing.toLowerCase().replace(/[^a-z0-9]+/g, '') === key);
          });
          if (!newTags.length) break;
          tags = [...tags, ...newTags].slice(0, targetCount);
          fullResponse += '\n\nДОПОЛНЕНИЕ К СПИСКУ:\n' + newTags.map(name => `[MOD: ${name}]`).join('\n');
        }
      }

      if (targetCount > 0 && tags.length < targetCount) {
        fullResponse += `\n\n⚠️ Модель смогла предложить только ${tags.length} из ${targetCount} запрошенных модов. Недостающие кандидаты не были выдуманы.`;
      }

      return json({
        response: fullResponse,
        model: MODEL,
        candidateCount: tags.length,
        requestedCount: targetCount || null,
        complete: targetCount > 0 ? tags.length >= targetCount : true
      }, 200, origin);
    } catch (error) {
      return json({ error: 'Ошибка Workers AI: ' + String(error.message || error).slice(0, 180) }, 502, origin);
    }
  }
};
