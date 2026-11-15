// Minimal reader for NetCDF-3 files (classic "CDF\x01" and 64-bit offset
// "CDF\x02"), as returned by the THREDDS NetCDF Subset Service with
// accept=netcdf. Numeric variables only; no external dependency.

const NC_DIMENSION = 10;
const NC_VARIABLE = 11;
const NC_ATTRIBUTE = 12;
const TYPES = { 1: ['byte', 1], 2: ['char', 1], 3: ['short', 2], 4: ['int', 4], 5: ['float', 4], 6: ['double', 8] };

export function readNetcdf3(buffer) {
  const view = new DataView(buffer);
  let o = 0;
  const u8 = new Uint8Array(buffer);
  if (u8[0] !== 67 || u8[1] !== 68 || u8[2] !== 70 || (u8[3] !== 1 && u8[3] !== 2)) {
    const text = new TextDecoder().decode(u8.slice(0, 300));
    throw new Error(`La respuesta no es un archivo NetCDF-3. Inicio: ${text.replace(/\s+/g, ' ').slice(0, 180)}`);
  }
  const version = u8[3];
  o = 4;
  const int = () => { const v = view.getInt32(o); o += 4; return v; };
  const pad = n => (4 - (n % 4)) % 4;
  const name = () => { const n = int(); const s = new TextDecoder().decode(u8.slice(o, o + n)); o += n + pad(n); return s; };
  const values = (type, n) => {
    const [kind, size] = TYPES[type];
    const out = kind === 'char' ? new TextDecoder().decode(u8.slice(o, o + n)) : Array.from({ length: n }, (_, i) => readValue(kind, o + i * size));
    o += n * size + pad(n * size);
    return out;
  };
  function readValue(kind, at) {
    switch (kind) {
      case 'byte': return view.getInt8(at);
      case 'short': return view.getInt16(at);
      case 'int': return view.getInt32(at);
      case 'float': return view.getFloat32(at);
      default: return view.getFloat64(at);
    }
  }
  const attrList = () => {
    const tag = int(); const n = int();
    const attrs = {};
    if (tag === 0 && n === 0) return attrs;
    if (tag !== NC_ATTRIBUTE) throw new Error('NetCDF-3: lista de atributos no válida.');
    for (let i = 0; i < n; i += 1) { const key = name(); const type = int(); const count = int(); const v = values(type, count); attrs[key] = Array.isArray(v) && v.length === 1 ? v[0] : v; }
    return attrs;
  };

  const numrecs = int();
  const dims = [];
  { const tag = int(); const n = int(); if (!(tag === 0 && n === 0)) { if (tag !== NC_DIMENSION) throw new Error('NetCDF-3: lista de dimensiones no válida.'); for (let i = 0; i < n; i += 1) dims.push({ name: name(), size: int() }); } }
  const globalAttrs = attrList();
  const vars = {};
  { const tag = int(); const n = int();
    if (!(tag === 0 && n === 0)) {
      if (tag !== NC_VARIABLE) throw new Error('NetCDF-3: lista de variables no válida.');
      for (let i = 0; i < n; i += 1) {
        const varName = name(); const ndims = int(); const dimIds = Array.from({ length: ndims }, () => int());
        const attrs = attrList(); const type = int(); const vsize = int();
        const begin = version === 2 ? Number(view.getBigInt64((o += 8) - 8)) : int();
        const isRecord = ndims > 0 && dims[dimIds[0]].size === 0;
        vars[varName] = { name: varName, dimIds, dims: dimIds.map(id => dims[id]), attrs, type, vsize, begin, isRecord };
      }
    } }

  const recordVars = Object.values(vars).filter(v => v.isRecord);
  const recordSize = recordVars.length === 1
    ? recordVars[0].dims.slice(1).reduce((p, d) => p * d.size, 1) * TYPES[recordVars[0].type][1]
    : recordVars.reduce((sum, v) => sum + v.vsize, 0);

  function read(varName) {
    const v = vars[varName];
    if (!v) throw new Error(`El archivo NetCDF no contiene la variable ${varName}.`);
    const [kind, size] = TYPES[v.type];
    if (kind === 'char') throw new Error(`${varName} no es numérica.`);
    const shape = v.dims.map(d => (d.size === 0 ? numrecs : d.size));
    const perRecord = shape.slice(v.isRecord ? 1 : 0).reduce((p, n) => p * n, 1);
    const records = v.isRecord ? shape[0] : 1;
    const out = new Float64Array(perRecord * records);
    const scale = Number.isFinite(v.attrs.scale_factor) ? v.attrs.scale_factor : 1;
    const offset = Number.isFinite(v.attrs.add_offset) ? v.attrs.add_offset : 0;
    for (let r = 0; r < records; r += 1) {
      const base = v.begin + (v.isRecord ? r * recordSize : 0);
      for (let i = 0; i < perRecord; i += 1) out[r * perRecord + i] = readValue(kind, base + i * size) * scale + offset;
    }
    return { shape, values: out, attrs: v.attrs };
  }

  return { version, numrecs, dims, globalAttrs, vars, read };
}
