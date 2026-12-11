// Cloudflare Pages Function: GET & POST /api/transcribe
// Uses Cloudflare Workers AI (Free Tier: 10,000 Neurons/day, no paid API key required).
// Supports bilingual English + Arabic (code-switching) transcription via Whisper Large v3 Turbo,
// plus optional Arabic script & harakat cleanup via Llama 3.1 8B.
//
// In Cloudflare Pages -> Settings -> Functions -> Workers AI bindings:
// Add binding named: AI

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const DEFAULT_BILINGUAL_PROMPT =
  'This is an Islamic Alim class lecture in English with Arabic words, Quranic phrases, and grammar terms in the middle. ' +
  'Keep English in English and write Arabic terms in Arabic script, such as: ' +
  'بسم الله الرحمن الرحيم، الحمد لله، صلى الله عليه وسلم، مبتدأ، خبر، فعل، فاعل، مفعول به، حرف جر، اسم مجرور، مضاف، مضاف إليه، صرف، نحو، فقه، لغة، إعراب، مرفوع، منصوب، مجرور.';

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: JSON_HEADERS });
}

export async function onRequestGet(context) {
  const { env } = context;
  const available = Boolean(env && env.AI);
  return new Response(
    JSON.stringify({
      available,
      model: '@cf/openai/whisper-large-v3-turbo'
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env || !env.AI) {
    return new Response(
      JSON.stringify({
        error: 'Cloudflare Workers AI binding (AI) is not configured yet.'
      }),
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

  const action = String(body?.action || 'transcribe');

  if (action === 'status') {
    return new Response(
      JSON.stringify({ available: true, model: '@cf/openai/whisper-large-v3-turbo' }),
      { status: 200, headers: JSON_HEADERS }
    );
  }

  // Optional bilingual cleanup: fixes misheard Arabic terms in English sentences and adds harakat
  if (action === 'polish') {
    const rawText = String(body?.text || '').trim().slice(0, 3500);
    if (!rawText) {
      return new Response(JSON.stringify({ error: 'Text is required.' }), {
        status: 400,
        headers: JSON_HEADERS
      });
    }
    const lesson = body?.lesson || null;
    const subjectHint = lesson
      ? `Class: ${lesson.category || ''} — "${lesson.title || ''}".`
      : 'Alim course class (Lugha, Sarf, Nahw, Fiqh).';

    const systemPrompt = [
      'You clean up bilingual English + Arabic transcripts from an Islamic Alim class.',
      subjectHint,
      'Rules:',
      '- Preserve the speaker\'s English sentences faithfully. Do NOT summarize or omit content.',
      '- Convert any obviously misheard or phonetic Arabic Islamic/grammar words in the middle of English sentences into accurate Arabic script with harakat (tashkeel).',
      '- Add clean harakat (tashkeel) to existing Arabic words and phrases.',
      '- Fix obvious punctuation and capitalization in English.',
      '- Return ONLY the cleaned bilingual transcript text with no intro or commentary.'
    ].join('\n');

    try {
      let result;
      try {
        result = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: rawText }
          ],
          max_tokens: 900,
          temperature: 0.2
        });
      } catch (_) {
        result = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fp8', {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: rawText }
          ],
          max_tokens: 900,
          temperature: 0.2
        });
      }
      const polished = String(result?.response || result?.result?.response || '').trim();
      if (!polished) {
        return new Response(JSON.stringify({ error: 'No polish result returned.' }), {
          status: 502,
          headers: JSON_HEADERS
        });
      }
      return new Response(JSON.stringify({ text: polished }), {
        status: 200,
        headers: JSON_HEADERS
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: 'Polish request failed.', detail: String(err?.message || err) }),
        { status: 502, headers: JSON_HEADERS }
      );
    }
  }

  // Default: transcribe base64 audio chunk with Whisper (English + Arabic in the middle)
  const audioBase64 = String(body?.audio || '').trim();
  if (!audioBase64) {
    return new Response(JSON.stringify({ error: 'Base64 audio payload is required.' }), {
      status: 400,
      headers: JSON_HEADERS
    });
  }

  // Guardrail against oversized payloads (~8MB base64 ~ 6MB binary)
  if (audioBase64.length > 8_500_000) {
    return new Response(
      JSON.stringify({ error: 'Audio chunk is too large. Please keep chunks under 6 MB.' }),
      { status: 413, headers: JSON_HEADERS }
    );
  }

  const lesson = body?.lesson || null;
  const customHint = lesson
    ? ` Current class: ${lesson.category || ''} — ${lesson.title || ''}.`
    : '';
  const initialPrompt = (String(body?.prompt || '').trim() || DEFAULT_BILINGUAL_PROMPT + customHint).slice(0, 600);

  try {
    // Primary model: Whisper Large v3 Turbo (handles EN + AR code-switching best)
    const turboResult = await env.AI.run('@cf/openai/whisper-large-v3-turbo', {
      audio: audioBase64,
      task: 'transcribe',
      initial_prompt: initialPrompt,
      vad_filter: true
    });

    const text = String(turboResult?.text || turboResult?.result?.text || '').trim();
    const segments = Array.isArray(turboResult?.segments) ? turboResult.segments : [];
    const language = turboResult?.transcription_info?.language || turboResult?.language || 'mixed';

    return new Response(
      JSON.stringify({
        text,
        segments,
        language,
        model: '@cf/openai/whisper-large-v3-turbo'
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (turboErr) {
    // Fallback model: standard @cf/openai/whisper (accepts byte array)
    try {
      const bytes = base64ToUint8Array(audioBase64);
      const fallbackResult = await env.AI.run('@cf/openai/whisper', {
        audio: Array.from(bytes)
      });
      const text = String(fallbackResult?.text || fallbackResult?.result?.text || '').trim();
      return new Response(
        JSON.stringify({
          text,
          segments: [],
          language: 'mixed',
          model: '@cf/openai/whisper'
        }),
        { status: 200, headers: JSON_HEADERS }
      );
    } catch (fallbackErr) {
      return new Response(
        JSON.stringify({
          error: 'Workers AI transcription failed.',
          detail: String(turboErr?.message || fallbackErr?.message || turboErr)
        }),
        { status: 502, headers: JSON_HEADERS }
      );
    }
  }
}
