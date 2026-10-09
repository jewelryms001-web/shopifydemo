/** Minimal OpenAI client (no SDK) for vision + gpt-image-1 generation. */

export function openAiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

function apiKey() {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error('OPENAI_API_KEY not set on portal');
  return key;
}

function mimeFromBuffer(buf: Buffer): string {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF') return 'image/webp';
  return 'image/jpeg';
}

export async function openAiVisionJson(opts: {
  instruction: string;
  images: Buffer[];
}): Promise<Record<string, unknown>> {
  const content: Array<{ type: string; text?: string; image_url?: { url: string } }> = [
    { type: 'text', text: opts.instruction },
  ];
  for (const img of opts.images) {
    const mime = mimeFromBuffer(img);
    content.push({
      type: 'image_url',
      image_url: { url: `data:${mime};base64,${img.toString('base64')}` },
    });
  }

  const model = process.env.OPENAI_VISION_MODEL?.trim() || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content }],
    }),
    signal: AbortSignal.timeout(90_000),
  });

  const json = (await res.json()) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
  };
  if (!res.ok) {
    throw new Error(json.error?.message || `OpenAI vision HTTP ${res.status}`);
  }
  const text = json.choices?.[0]?.message?.content?.trim() || '{}';
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text };
  }
}

export async function openAiGenerateImage(prompt: string): Promise<Buffer> {
  const model = process.env.OPENAI_IMAGE_MODEL?.trim() || 'gpt-image-1';
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      prompt,
      size: '1024x1024',
      quality: 'medium',
    }),
    signal: AbortSignal.timeout(180_000),
  });

  const json = (await res.json()) as {
    error?: { message?: string };
    data?: { b64_json?: string }[];
  };
  if (!res.ok) {
    throw new Error(json.error?.message || `OpenAI image HTTP ${res.status}`);
  }
  const b64 = json.data?.[0]?.b64_json;
  if (!b64) throw new Error('OpenAI image: empty b64_json');
  return Buffer.from(b64, 'base64');
}
