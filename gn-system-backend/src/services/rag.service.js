/**
 * Lightweight in-memory RAG layer over GN_KNOWLEDGE_BASE.
 *
 * Chunks the knowledge base into its logical sections, embeds each chunk
 * once at boot using a local (offline, no-API-key) embedding model via
 * @xenova/transformers, and at query time embeds the citizen's question
 * and ranks chunks by cosine similarity. Only the top-k chunks are injected
 * into the chatbot's system prompt instead of the full knowledge base text.
 *
 * Fail-open: any error during init or retrieval resolves to `null`, which
 * tells the caller (chatbot.service.js) to fall back to dumping the full
 * knowledge base, so a broken embedding pipeline never breaks the chatbot.
 */

const { GN_KNOWLEDGE_BASE } = require("../utils/gnKnowledgeBase");

const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";

let embedFn = null; // (text) => Promise<number[]>
let store = []; // [{ text, vector }]
let initPromise = null;
let initFailed = false;

const chunkKnowledgeBase = (rawText) => {
  // Split before each numbered section ("1. ", "2. ", ...) and before the
  // UNVERIFIED section header — these are the document's own logical
  // section boundaries.
  const rawParts = rawText.split(/\n(?=\d+\.\s|UNVERIFIED\b)/);
  const parts = rawParts.map((p) => p.trim()).filter(Boolean);

  // The leading fragment ("RELIABLE BACKGROUND (...):") has no numbered
  // heading of its own — merge it into the first real section instead of
  // keeping it as a near-empty chunk.
  if (parts.length > 1 && !/^\d+\.\s|^UNVERIFIED\b/.test(parts[0])) {
    parts[1] = `${parts[0]}\n\n${parts[1]}`;
    parts.shift();
  }

  return parts;
};

const cosineSim = (a, b) => {
  // all-MiniLM-L6-v2 output is L2-normalized when normalize:true is passed,
  // so dot product already equals cosine similarity.
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
};

const embed = async (text) => {
  const output = await embedFn(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
};

const init = () => {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const started = Date.now();
    try {
      // @xenova/transformers ships as an ESM-only package; this CJS service
      // loads it via dynamic import.
      const { pipeline } = await import("@xenova/transformers");
      embedFn = await pipeline("feature-extraction", EMBEDDING_MODEL);

      const chunks = chunkKnowledgeBase(GN_KNOWLEDGE_BASE);
      const vectors = [];
      for (const text of chunks) {
        const vector = await embed(text);
        vectors.push({ text, vector });
      }
      store = vectors;

      console.log(
        `[rag.service] embedded ${chunks.length} knowledge base chunks in ${Date.now() - started}ms`
      );
    } catch (err) {
      initFailed = true;
      console.error(
        `[rag.service] embedding init failed (${err.message}) — chatbot will fall back to full knowledge base dump`
      );
    }
  })();

  return initPromise;
};

// Kick off embedding at module load (server boot) rather than on first request.
init();

/**
 * Returns the top-k knowledge base chunks most relevant to `query`, or
 * `null` if retrieval isn't available (init failed, still loading with no
 * usable store, or an error occurred) — callers should fall back to the
 * full knowledge base text in that case.
 */
exports.retrieveRelevantChunks = async (query, topK = 4) => {
  await init();

  if (initFailed || !embedFn || store.length === 0) {
    return null;
  }

  try {
    const queryVector = await embed(query);
    const scored = store.map(({ text, vector }) => ({
      text,
      score: cosineSim(queryVector, vector),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  } catch (err) {
    console.error(`[rag.service] retrieval failed (${err.message}) — falling back to full dump`);
    return null;
  }
};

exports.isReady = () => !initFailed && store.length > 0;
