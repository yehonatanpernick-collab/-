// Photo analysis with Claude: looks at one drone photo and returns which known symptoms it shows.
// The result only adds evidence to the rule engine; prices always come from public/engine.js.
import Anthropic from '@anthropic-ai/sdk';
import { SYMPTOMS, MODELS } from '../public/engine.js';

export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['is_drone', 'summary', 'findings', 'symptoms'],
  properties: {
    is_drone: { type: 'boolean', description: 'Whether the photo shows a drone or drone part.' },
    summary: { type: 'string', description: 'One or two sentences in Hebrew describing the visible damage.' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['part', 'damage'],
        properties: {
          part: { type: 'string', description: 'The part, in Hebrew.' },
          damage: { type: 'string', description: 'What is wrong with it, in Hebrew.' },
        },
      },
    },
    symptoms: {
      type: 'array',
      description: 'Ids of the symptoms that are clearly visible in the photo.',
      items: { type: 'string', enum: SYMPTOMS.map((s) => s.id) },
    },
  },
};

const SYSTEM = `You inspect photos of DJI consumer drones for a repair lab.
Report only damage you can actually see. If something is unclear, leave it out rather than guess.
Write summary, part and damage in Hebrew. Choose symptom ids only from the schema's list:
${SYMPTOMS.map((s) => `${s.id}: ${s.label}`).join('\n')}`;

let client;
function getClient() {
  client ??= new Anthropic(); // credentials come from the environment (ANTHROPIC_API_KEY or `ant auth login`)
  return client;
}

export class PhotoAnalysisError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export async function analyzePhoto({ imageBase64, mediaType, model }) {
  if (!ALLOWED_TYPES.includes(mediaType)) throw new PhotoAnalysisError('unsupported image type', 400);
  if (typeof imageBase64 !== 'string' || imageBase64.length === 0) throw new PhotoAnalysisError('missing image', 400);
  if (Buffer.byteLength(imageBase64, 'base64') > MAX_IMAGE_BYTES) throw new PhotoAnalysisError('image too large', 413);
  const drone = MODELS.find((m) => m.id === model);

  let response;
  try {
    response = await getClient().beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
          { type: 'text', text: `Drone model: ${drone ? drone.name : 'unknown'}. What damage is visible?` },
        ],
      }],
    });
  } catch (err) {
    // CredentialsError: no key or `ant auth login` profile was found, so nothing was sent.
    if (err instanceof Anthropic.CredentialsError || err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      throw new PhotoAnalysisError('photo analysis is not configured', 503);
    }
    if (err instanceof Anthropic.RateLimitError) throw new PhotoAnalysisError('busy, try again soon', 429);
    if (err instanceof Anthropic.BadRequestError) throw new PhotoAnalysisError('the image could not be analyzed', 422);
    if (err instanceof Anthropic.APIError) throw new PhotoAnalysisError('analysis service error', 502);
    throw err;
  }

  if (response.stop_reason === 'refusal') throw new PhotoAnalysisError('the image could not be analyzed', 422);
  if (response.stop_reason === 'max_tokens') throw new PhotoAnalysisError('analysis was cut off', 502);
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let data;
  try { data = JSON.parse(text); } catch { throw new PhotoAnalysisError('analysis returned invalid data', 502); }
  return sanitize(data);
}

// Validate the model's JSON strictly before it reaches the browser.
export function sanitize(data) {
  const known = new Set(SYMPTOMS.map((s) => s.id));
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  return {
    is_drone: data?.is_drone === true,
    summary: str(data?.summary, 400),
    findings: (Array.isArray(data?.findings) ? data.findings : []).slice(0, 8)
      .map((f) => ({ part: str(f?.part, 60), damage: str(f?.damage, 160) }))
      .filter((f) => f.part && f.damage),
    symptoms: [...new Set((Array.isArray(data?.symptoms) ? data.symptoms : []).filter((s) => known.has(s)))],
  };
}
