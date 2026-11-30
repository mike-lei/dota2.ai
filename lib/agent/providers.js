/**
 * Provider settings for the review agent (DeepSeek, Gemini). Pure: reads an env object,
 * returns the settings for an OpenAI-compatible client. No key is ever
 * returned in a loggable field other than `apiKey`. Server and scripts only:
 * a page imports models.js (ids and names), never this file.
 *
 * - deepseek: DEEPSEEK_API_KEY, model from DEEPSEEK_MODEL (default
 *   deepseek-flash = DeepSeek 4.1 Flash). The deep review is an offline job
 *   with no 40 s deadline, so thinking is ON unless DEEP_REVIEW_THINKING=disabled
 *   (the server's DEEPSEEK_THINKING default stays off for its streaming routes).
 * - gemini: GEMINI_API_KEY, through Google's OpenAI-compatible endpoint. Offered
 *   only when its key is set; DeepSeek stays the default whenever it is offered.
 */
import { resolveDeepSeekConfig } from '../llmConfig.js';
import { AGENT_MODEL_IDS, DEFAULT_AGENT_MODEL } from './models.js';

export const DEEP_REVIEW_PROVIDERS = ['deepseek', 'gemini'];
/** Each offered when its provider's key is set (DEEPSEEK_API_KEY, GEMINI_API_KEY). */
export const DEFAULT_OFFERED_MODELS = Object.freeze(['deepseek-flash', 'gemini-4-hydrogen']);
export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';

/**
 * @param {'deepseek' | 'gemini'} provider
 * @param {string | null} model the upstream model name, or null for the provider's own (env, then default)
 */
function settings(provider, model, env) {
  const thinking = env.DEEP_REVIEW_THINKING === 'disabled' ? 'disabled' : 'enabled';
  if (provider === 'deepseek') {
    if (!env.DEEPSEEK_API_KEY) return { ok: false, error: 'missing_key', needs: 'DEEPSEEK_API_KEY' };
    return {
      ok: true,
      provider,
      baseURL: 'https://api.deepseek.com',
      apiKey: env.DEEPSEEK_API_KEY,
      model: model ?? resolveDeepSeekConfig(env).model,
      thinking,
      extraBody: { thinking: { type: thinking } },
    };
  }
  if (provider === 'gemini') {
    const apiKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
    if (!apiKey) return { ok: false, error: 'missing_key', needs: 'GEMINI_API_KEY' };
    // No DeepSeek thinking switch: Gemini thinks by its own default.
    return { ok: true, provider, baseURL: GEMINI_BASE_URL, apiKey, model: model ?? 'gemini-4-hydrogen', thinking: 'enabled', extraBody: {} };
  }
  return { ok: false, error: 'unknown_provider' };
}

/**
 * Provider settings with the model its own env names.
 * @param {string} name
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ ok: true, provider: string, baseURL: string, apiKey: string, model: string, thinking: 'enabled' | 'disabled', extraBody: object } | { ok: false, error: 'unknown_provider' | 'missing_key', needs?: string }}
 */
export function deepReviewProvider(name, env = {}) {
  return settings(name, null, env);
}

/** A model id of models.js → its provider and the model name sent upstream (null: the provider's own). */
const BY_ID = {
  // DEEPSEEK_MODEL decides what the DeepSeek entry sends.
  'deepseek-flash': ['deepseek', null],
  'gemini-4-hydrogen': ['gemini', 'gemini-4-hydrogen'],
};

/**
 * The settings for one model id of models.js.
 * @returns {ReturnType<typeof deepReviewProvider> & { id?: string }}
 */
export function agentModel(id, env = {}) {
  const spec = Object.hasOwn(BY_ID, id) ? BY_ID[id] : null;
  if (!spec) return { ok: false, error: 'unknown_provider' };
  const out = settings(spec[0], spec[1], env);
  return out.ok ? { ...out, id } : out;
}

/**
 * The models this server offers: each one whose provider's key is set. DeepSeek is the default when it is offered.
 * @returns {{ default: string | null, models: (ReturnType<typeof agentModel> & { ok: true, id: string })[], skipped: { id: string, error: string, needs?: string }[] }}
 */
export function agentModels(env = {}) {
  const models = [];
  const skipped = [];
  for (const id of AGENT_MODEL_IDS) {
    if (!DEFAULT_OFFERED_MODELS.includes(id)) continue;
    const m = agentModel(id, env);
    if (m.ok) models.push(m); else skipped.push({ id, error: m.error, ...(m.needs ? { needs: m.needs } : {}) });
  }
  return { default: models.find((m) => m.id === DEFAULT_AGENT_MODEL)?.id ?? models[0]?.id ?? null, models, skipped };
}
