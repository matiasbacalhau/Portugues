// Carga el contenido compilado (data/*.json). El service worker lo cachea para que ande offline.
const get = async path => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Error al cargar ${path}: HTTP ${res.status}`);
  return res.json();
};

export async function loadContent() {
  const [curriculum, lexicon, ltMap, templates] = await Promise.all([get('data/curriculum.json'), get('data/lexicon.json'), get('data/lt-map.json'), get('data/templates.json')]);
  const ids = [...new Set(curriculum.topics.filter(t => t.unit).map(t => t.unit))];
  const units = Object.fromEntries(await Promise.all(ids.map(async id => {
    const [level, num] = id.split('.');
    return [id, await get(`data/levels/${level}/unit-${num.slice(1)}.json`)];
  })));
  return { curriculum, lexicon, ltMap, templates, units };
}
