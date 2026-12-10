// Cloudflare Worker with Static Assets + Free Workers AI (/api/ai-tutor)
// Static site files live in ./public and are served via env.ASSETS.

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

async function handleAiTutor(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: JSON_HEADERS });
  }
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: JSON_HEADERS
    });
  }
  if (!env || !env.AI) {
    return new Response(
      JSON.stringify({ error: 'Cloudflare Workers AI binding (AI) is not configured.' }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return new Response(JSON.stringify({ error: 'Invalid JSON request.' }), {
      status: 400,
      headers: JSON_HEADERS
    });
  }

  const userMessage = String(body?.message || '').trim().slice(0, 1200);
  if (!userMessage) {
    return new Response(JSON.stringify({ error: 'Message is required.' }), {
      status: 400,
      headers: JSON_HEADERS
    });
  }

  const lesson = body?.lesson || null;
  const note = String(body?.note || '').trim().slice(0, 600);
  const history = Array.isArray(body?.history) ? body.history.slice(-6) : [];

  const lessonContext = lesson
    ? `Current lesson: ${lesson.category || ''} — "${lesson.title || ''}"${lesson.description ? ` (Topics: ${lesson.description})` : ''}.`
    : 'Student is studying Alim course recordings (Lugha, Sarf, Nahw, Fiqh).';

  const systemPrompt = [
    'You are a friendly, accurate Classical & Madinah Arabic tutor helping a student in an Alim program (Lugha, Sarf, Nahw, and Fiqh).',
    lessonContext,
    note ? `Student's personal notes for this lesson: ${note}` : '',
    'Rules:',
    '- Always include full Arabic vowel marks (harakat / tashkeel) on Arabic words and example sentences.',
    '- Provide clear transliteration and concise English meanings.',
    '- Keep explanations structured, beginner-friendly, and concise (under 220 words unless asked for a full conjugation table).',
    '- For I\'rab questions, clearly name each word\'s role (Mubtada\', Khabar, Fi\'l, Fa\'il, Maf\'ul bihi, Harf Jarr, Ism Majrur) and case ending.'
  ].filter(Boolean).join('\n');

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map(m => ({ role: m.role, content: m.content.slice(0, 800) })),
    { role: 'user', content: userMessage }
  ];

  try {
    const result = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages,
      max_tokens: 550,
      temperature: 0.4
    });

    const reply = result?.response || result?.result?.response || '';
    if (!reply) {
      return new Response(JSON.stringify({ error: 'No response from AI model.' }), {
        status: 502,
        headers: JSON_HEADERS
      });
    }
    return new Response(JSON.stringify({ reply }), { status: 200, headers: JSON_HEADERS });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: 'Workers AI request failed.', detail: String(err?.message || err) }),
      { status: 502, headers: JSON_HEADERS }
    );
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/ai-tutor') {
      return handleAiTutor(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
