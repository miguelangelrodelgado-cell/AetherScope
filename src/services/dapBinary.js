// Minimal reader for OPeNDAP DAP2 binary responses (.dods): a DDS text header,
// the line "Data:", then XDR-encoded arrays (big-endian). Supports numeric
// arrays and Grids of numeric arrays, which is what THREDDS returns for a
// NetCDF variable with coordinate variables. No external dependency.

const TYPE_BYTES = { Float32: 4, Float64: 8, Int32: 4, UInt32: 4, Int16: 4, UInt16: 4 };

/** Typed array declarations of a DDS in declaration (= transmission) order. */
export function parseDds(dds) {
  const declarations = [];
  const pattern = /(Float32|Float64|Int32|UInt32|Int16|UInt16|Byte|Int8)\s+([\w.]+)((?:\s*\[[^\]]+\])+)\s*;/g;
  for (const match of String(dds).matchAll(pattern)) {
    const dims = [...match[3].matchAll(/\[\s*(?:([\w.]+)\s*=\s*)?(\d+)\s*\]/g)].map(d => ({ name: d[1] || null, size: Number(d[2]) }));
    declarations.push({ type: match[1], name: match[2], dims });
  }
  return declarations;
}

function findDataStart(bytes) {
  // "Data:\n" separates the DDS from the XDR payload.
  const marker = [68, 97, 116, 97, 58]; // "Data:"
  for (let i = 0; i < bytes.length - 6; i += 1) {
    if (marker.every((code, k) => bytes[i + k] === code)) {
      let start = i + marker.length;
      if (bytes[start] === 13) start += 1; // \r
      if (bytes[start] === 10) start += 1; // \n
      return { headerEnd: i, dataStart: start };
    }
  }
  return null;
}

/**
 * Decode a .dods ArrayBuffer. Returns { dds, arrays: { name: { dims, values } } }.
 * Values are Float64Array regardless of the wire type.
 */
export function decodeDods(buffer) {
  const bytes = new Uint8Array(buffer);
  const position = findDataStart(bytes);
  if (!position) {
    const text = new TextDecoder().decode(bytes.slice(0, 400));
    throw new Error(`La respuesta OPeNDAP no contiene datos binarios. Inicio de la respuesta: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
  }
  const dds = new TextDecoder().decode(bytes.slice(0, position.headerEnd));
  const declarations = parseDds(dds);
  if (!declarations.length) throw new Error('No se reconoció ninguna variable numérica en el encabezado OPeNDAP (DDS).');
  if (declarations.some(d => !(d.type in TYPE_BYTES))) throw new Error('El encabezado OPeNDAP contiene un tipo de dato no soportado por este lector.');

  const view = new DataView(buffer, position.dataStart);
  let offset = 0;
  const arrays = {};
  for (const declaration of declarations) {
    const expected = declaration.dims.reduce((product, dim) => product * dim.size, 1);
    if (offset + 8 > view.byteLength) throw new Error(`Respuesta OPeNDAP incompleta al leer ${declaration.name}.`);
    const count = view.getUint32(offset); offset += 4;
    const repeated = view.getUint32(offset); offset += 4;
    if (count !== expected || repeated !== expected) {
      throw new Error(`Tamaño inesperado en ${declaration.name}: el encabezado indica ${expected} valores y los datos ${count}.`);
    }
    const width = TYPE_BYTES[declaration.type];
    if (offset + count * width > view.byteLength) throw new Error(`Respuesta OPeNDAP incompleta en ${declaration.name}.`);
    const values = new Float64Array(count);
    for (let i = 0; i < count; i += 1) {
      switch (declaration.type) {
        case 'Float32': values[i] = view.getFloat32(offset); break;
        case 'Float64': values[i] = view.getFloat64(offset); break;
        case 'Int32': case 'Int16': values[i] = view.getInt32(offset); break;
        default: values[i] = view.getUint32(offset);
      }
      offset += width;
    }
    // Grids transmit ARRAY then MAPS; a map name may repeat the array name prefix.
    const key = declaration.name.split('.').pop();
    arrays[arrays[key] ? `${key}#${Object.keys(arrays).length}` : key] = { dims: declaration.dims, values };
  }
  return { dds, arrays };
}
