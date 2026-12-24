// Koleksiyon kodunun kullandığı kadar MongoDB: tek kullanıcı, noktalı alanlar ve $set/$inc/$min/$unset/$addToSet.
const at = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
const put = (o, path, fn) => {
  const keys = path.split('.');
  const last = keys.pop();
  const box = keys.reduce((v, k) => (v[k] ??= {}), o);
  const next = fn(box[last]);
  if (next === undefined) delete box[last]; else box[last] = next;
};

function memoryUser(doc) {
  const matches = (q) => Object.entries(q).every(([k, v]) => String(at(doc, k)) === String(v));
  const apply = (u) => {
    for (const [k, v] of Object.entries(u.$set || {})) put(doc, k, () => v);
    for (const [k, v] of Object.entries(u.$inc || {})) put(doc, k, (x) => (x || 0) + v);
    for (const [k, v] of Object.entries(u.$min || {})) put(doc, k, (x) => (x === undefined || v < x ? v : x));
    for (const k of Object.keys(u.$unset || {})) put(doc, k, () => undefined);
    for (const [k, v] of Object.entries(u.$addToSet || {})) put(doc, k, (x) => [...new Set([...(x || []), ...v.$each])]);
  };
  return {
    doc,
    updateOne: async (q, u) => { if (matches(q)) apply(u); return {}; },
    findOneAndUpdate: (q, u) => ({
      select: async () => { if (!matches(q)) return null; apply(u); return structuredClone(doc); },
    }),
  };
}

module.exports = { memoryUser };
