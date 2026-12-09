import useRemoteData from './useRemoteData.js';
import { buildApiUrl, fetchJson } from '../lib/api.mjs';
import { normalizePrediction } from '../lib/predictions.mjs';

export default function usePredictions(query) {
  return useRemoteData({
    requestKey: JSON.stringify(query),
    load: async signal => {
      const url = buildApiUrl(import.meta.env.VITE_API_URL, 'detection/predictions', query, window.location.href);
      return normalizePrediction(await fetchJson(url, { signal, timeoutMs: 55000 }), query);
    },
  });
}
