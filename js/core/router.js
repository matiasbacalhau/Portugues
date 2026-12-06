// Router por hash: "#/ajustes" → { view: 'ajustes', params: [] }.
const safeDecode = s => {
  try { return decodeURIComponent(s); } catch { return s; }
};

export function parseHash(hash) {
  const [view, ...params] = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(safeDecode);
  return { view: view ?? 'home', params };
}
