/**
 * Chrome Built-in AI (Prompt API / Gemini Nano) adapter.
 * Runs inside extension Window contexts (Side Panel / Options), not Service Workers.
 * Requires zero API keys and has zero cloud rate limits.
 */

export async function checkChromeAIAvailability() {
  const lm = globalThis.LanguageModel;
  if (!lm || typeof lm.availability !== 'function') {
    return { supported: false, multimodal: false, status: 'unavailable' };
  }

  try {
    const mmStatus = await lm.availability({
      expectedInputs: [{ type: 'text' }, { type: 'image' }],
      expectedOutputs: [{ type: 'text' }],
    });
    if (mmStatus && mmStatus !== 'unavailable') {
      return { supported: true, multimodal: true, status: mmStatus };
    }
  } catch {
    // Multimodal not supported on this Chrome version; check text-only
  }

  try {
    const textStatus = await lm.availability({
      expectedInputs: [{ type: 'text' }],
      expectedOutputs: [{ type: 'text' }],
    });
    return {
      supported: Boolean(textStatus && textStatus !== 'unavailable'),
      multimodal: false,
      status: textStatus || 'unavailable',
    };
  } catch {
    return { supported: false, multimodal: false, status: 'unavailable' };
  }
}

async function dataUrlToImageBitmapOrBlob(dataUrl) {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch {
      return blob;
    }
  }
  return blob;
}

export async function runChromeBuiltInAI({
  systemPrompt,
  userPrompt,
  imageDataUrl = null,
  onDelta,
  onDownloadProgress,
  signal,
}) {
  const avail = await checkChromeAIAvailability();
  if (!avail.supported) {
    throw new Error(
      'Chrome IA Local (Gemini Nano) não está ativo neste Chrome ainda. ' +
      'Para usar grátis sem API key: use Google Gemini (gemini-4-hydrogen), Groq (console.groq.com) ou Ollama local.'
    );
  }

  const useImage = Boolean(imageDataUrl && avail.multimodal);
  const expectedInputs = useImage
    ? [{ type: 'text' }, { type: 'image' }]
    : [{ type: 'text' }];

  const session = await globalThis.LanguageModel.create({
    initialPrompts: systemPrompt ? [{ role: 'system', content: systemPrompt }] : undefined,
    expectedInputs,
    expectedOutputs: [{ type: 'text' }],
    signal,
    monitor(m) {
      m.addEventListener('downloadprogress', (e) => {
        if (onDownloadProgress) onDownloadProgress(e.loaded);
      });
    },
  });

  try {
    let input = userPrompt;
    if (useImage) {
      const imgValue = await dataUrlToImageBitmapOrBlob(imageDataUrl);
      input = [
        {
          role: 'user',
          content: [
            { type: 'image', value: imgValue },
            { type: 'text', value: userPrompt },
          ],
        },
      ];
    }

    if (typeof session.promptStreaming === 'function') {
      const stream = session.promptStreaming(input, { signal });
      let fullText = '';
      for await (const chunk of stream) {
        if (signal?.aborted) break;
        // Chrome Prompt API may yield incremental deltas or cumulative strings depending on version
        if (chunk.startsWith(fullText) && fullText.length > 0 && chunk.length > fullText.length) {
          const delta = chunk.slice(fullText.length);
          fullText = chunk;
          if (onDelta) onDelta(delta, fullText);
        } else {
          fullText += chunk;
          if (onDelta) onDelta(chunk, fullText);
        }
      }
      return fullText.trim();
    }

    const result = await session.prompt(input, { signal });
    const text = String(result || '').trim();
    if (text && onDelta) onDelta(text, text);
    return text;
  } finally {
    session.destroy?.();
  }
}
