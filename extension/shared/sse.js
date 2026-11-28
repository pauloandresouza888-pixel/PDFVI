/**
 * Universal Server-Sent Events (SSE) parser & format-specific delta extractors
 * for OpenAI-compatible, Anthropic Messages, and Google Gemini streams.
 */

export async function* readSSEStream(readableStream) {
  const reader = readableStream.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let currentEvent = null;
  let dataLines = [];

  const flushEvent = () => {
    if (dataLines.length === 0) {
      currentEvent = null;
      return null;
    }
    const payload = dataLines.join('\n');
    const evt = { event: currentEvent, data: payload };
    currentEvent = null;
    dataLines = [];
    return evt;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIdx;
      while ((newlineIdx = buffer.indexOf('\n')) !== -1) {
        let line = buffer.slice(0, newlineIdx);
        buffer = buffer.slice(newlineIdx + 1);
        if (line.endsWith('\r')) line = line.slice(0, -1);

        if (line === '') {
          const evt = flushEvent();
          if (evt) {
            if (evt.data.trim() === '[DONE]') return;
            yield evt;
          }
          continue;
        }

        if (line.startsWith(':')) continue;
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const rawLine of buffer.split(/\r?\n/)) {
        const line = rawLine.trimEnd();
        if (!line) {
          const evt = flushEvent();
          if (evt && evt.data.trim() !== '[DONE]') yield evt;
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        } else if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        }
      }
    }
    const lastEvt = flushEvent();
    if (lastEvt && lastEvt.data.trim() !== '[DONE]') yield lastEvt;
  } finally {
    reader.releaseLock();
  }
}

export function extractDeltaFromSSEEvent(format, evt) {
  const raw = (evt?.data || '').trim();
  if (!raw || raw === '[DONE]') return '';

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return '';
  }

  if (parsed?.error) {
    const msg = parsed.error.message || JSON.stringify(parsed.error);
    throw new Error(msg);
  }

  if (format === 'anthropic') {
    if (parsed.type === 'content_block_delta' && parsed.delta?.type === 'text_delta') {
      return parsed.delta.text || '';
    }
    return '';
  }

  if (format === 'gemini') {
    const parts = parsed.candidates?.[0]?.content?.parts || [];
    let text = '';
    for (const part of parts) {
      // Gemini 4 thinking mode can emit thought: true parts; exclude internal reasoning from visible answer.
      if (part.thought === true) continue;
      if (typeof part.text === 'string') text += part.text;
    }
    return text;
  }

  // OpenAI / OpenRouter / Custom
  const delta = parsed.choices?.[0]?.delta;
  if (!delta) return '';
  if (typeof delta.content === 'string') return delta.content;
  if (Array.isArray(delta.content)) {
    return delta.content
      .filter((c) => c?.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join('');
  }
  return '';
}

export function extractTextFromJSONResponse(format, data) {
  if (!data) return '';
  if (data.error) {
    throw new Error(data.error.message || JSON.stringify(data.error));
  }

  if (format === 'anthropic') {
    const blocks = data.content || [];
    return blocks
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('');
  }

  if (format === 'gemini') {
    const parts = data.candidates?.[0]?.content?.parts || [];
    return parts
      .filter((p) => p.thought !== true && typeof p.text === 'string')
      .map((p) => p.text)
      .join('');
  }

  // OpenAI / OpenRouter / Custom
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((c) => c?.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join('');
  }
  return '';
}
