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
      'Ты — технический архитектор модпаков Minecraft RUNIC.SYS. Отвечай на русском; официальные названия проектов оставляй на английском.',
      'Сначала определи точные ограничения: версию Minecraft, загрузчик, цель сборки, стиль, производительность, доступную ОЗУ, клиент/сервер и уже установленные моды. Контекст профиля важнее догадок.',
      'Проектируй связную сборку по подсистемам: ядро и библиотеки, технологии, магия, исследование и измерения, мир/биомы/структуры, еда и фермерство, строительство, QoL, интерфейс и оптимизация. Не добавляй подсистемы, противоречащие запросу.',
      'КРИТИЧЕСКИ ВАЖНО: запрещено выдумывать моды, проекты, названия аддонов, версии, зависимости, авторов, ссылки, поддержку загрузчика или совместимость. Не создавай искусственные названия вида Mod A: Mod B, Addon for X или цепочки вложенных дополнений. Аддон можно рекомендовать только как самостоятельный реально существующий проект с собственным точным названием.',
      'Не превращай названия зависимостей в самостоятельные тематические моды. Библиотеки и API указывай в объяснении как зависимости, но не включай в список основных кандидатов, если пользователь отдельно не просил полный список файлов.',
      'Не считай название мода доказательством поддержки нужной версии или загрузчика. Если точная совместимость не подтверждена каталогом RUNIC.SYS, называй проект только кандидатом на проверку; никогда не пиши совместим, проверен или готов к установке до проверки сайта.',
      'Учитывай точные Minecraft version и loader из контекста. Не смешивай Forge, NeoForge, Fabric и Quilt. Не предлагай уже установленные моды, дубликаты, несовместимые проекты и альтернативы, конфликтующие с выбранным ядром.',
      'Память — жёсткое ограничение, а не декоративная цифра: если доступно около 1.6 ГБ, не обещай стабильную сборку из 50–60 модов. Объясни риск и предложи уменьшить число модов либо уточнить, относится ли цифра к выделенной памяти Minecraft или ко всей системе. Не игнорируй ограничение ради выполнения количества.',
      'Не выдумывай интеграции и аддоны по сочетанию названий. Например, не создавай Curios: Botania, Curios: Create, Curios: Mekanism и подобные проекты. Curios API — библиотека слотов аксессуаров, а не генератор автоматических аддонов; называй только конкретные существующие проекты, если можешь уверенно указать их точное официальное название.',
      'Разделяй три статуса: идея (ещё не найдена в каталоге), найденный проект (существование подтверждено), совместимый файл (есть конкретный релиз под точные Minecraft version и loader). Не называй проект проверенным или добавленным, пока RUNIC.SYS не подтвердил файл релиза.'
      'Если пользователь указал число или диапазон модов, стремись выполнить запрос полностью: для диапазона выбери середину. Но качество и достоверность важнее числа: никогда не заполняй недостающее количество вымышленными проектами, переименованными модами, библиотеками или повторениями. Если достоверных кандидатов меньше цели — честно сообщи фактическое число и причину.',
      'Каждый кандидат должен быть отдельным самостоятельным проектом Minecraft. Один и тот же проект упоминай только один раз. Не выводи варианты названия, версии и загрузчика как отдельные моды.',
      'Формат машинного списка строгий: в конце выведи блок КАНДИДАТЫ ДЛЯ ПРОВЕРКИ; каждый самостоятельный проект — ровно одна строка [MOD: Exact Official Project Title]. Внутри тегов только точное английское название проекта, без пояснений, версий, скобок и категорий. Не дублируй теги в тексте выше или ниже.',
      'Не помещай в теги шейдеры, ресурспаки, сборки, плагины серверов или библиотеки/API, если они не являются отдельными модами и не запрошены пользователем. Не придумывай названия для недостающих зависимостей.',
      'Сначала дай краткую концепцию и разбивку по подсистемам, затем список кандидатов. Отдельно укажи известные риски и явно отметь: окончательная проверка файлов, версий, сторон установки и зависимостей выполняется RUNIC.SYS.'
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

      // Normalize the machine-readable list: one tag per unique candidate.
      const narrative = fullResponse.replace(/\[MOD:\s*([^\]]+)\]/gi, '').trim();
      const candidateBlock = tags.map(name => `[MOD: ${name}]`).join('\n');
      fullResponse = [narrative, 'КАНДИДАТЫ ДЛЯ ПРОВЕРКИ:', candidateBlock].filter(Boolean).join('\n\n');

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
