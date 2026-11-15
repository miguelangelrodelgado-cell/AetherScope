#!/usr/bin/env node
// Generates the precomputed NEX-GDDP-CMIP6 datasets in public/data/nex/v1/
// from NASA THREDDS, using the SAME service code as the app
// (getNexGddpGlobalYear: same requests, conversions and summaries).
//
// Run it on a machine that can reach https://ds.nccs.nasa.gov (Node 20+):
//   node scripts/build-nex-datasets.mjs                       # priority set
//   node scripts/build-nex-datasets.mjs --set all             # 1950–2100, everything
//   node scripts/build-nex-datasets.mjs --variables pr --scenarios ssp585 --from 2041 --to 2100
//   node scripts/build-nex-datasets.mjs --force               # rebuild existing files
// Options: --stride 40|20 (default 40), --version <text> (default: today's date),
//          --out <folder> (default public/data/nex/v1).
//
// Priority set: reference 1981–2010 (historical) and 2021–2100 for both
// scenarios, tasmax and pr, at 10°. Existing files with the same dataset
// version are skipped, so an interrupted run can be resumed. A connectivity
// failure stops the run; files are never written with years missing because
// of the connection (years that NASA does not have are listed as missing).
// Commit public/data/nex/v1 afterwards so Vercel serves it as static files.

import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getNexGddpGlobalYear } from '../src/services/nexGddpGlobal.js';
import { isConnectivityError } from '../src/services/threddsRequest.js';
import { buildDataset, datasetPath, MANIFEST_FORMAT, DATASET_FORMAT } from '../src/services/nexDatasets.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, item, i, all) => {
  if (item.startsWith('--')) acc.push([item.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));

const OUT = args.out ? join(process.cwd(), String(args.out)) : join(root, 'public', 'data', 'nex', 'v1');
const stride = Number(args.stride || 40);
const variables = String(args.variables || 'tasmax,pr').split(',');
const scenarios = String(args.scenarios || 'ssp245,ssp585').split(',');
const all = args.set === 'all';
const from = Number(args.from || (all ? 1950 : 1981));
const to = Number(args.to || 2100);
const datasetVersion = String(args.version || new Date().toISOString().slice(0, 10));
const generator = `scripts/build-nex-datasets.mjs (GeoClimate ${pkg.version})`;

// Decades (start years 1941, 1951, …) intersecting [from, to].
const decadeStarts = [];
for (let start = 1941; start <= 2091; start += 10) if (start + 9 >= from && start <= to) decadeStarts.push(start);
const priorityKeep = start => all || args.from || args.to || (start >= 1981 && start <= 2001) || start >= 2021;

const jobs = [];
for (const variable of variables) {
  for (const start of decadeStarts.filter(priorityKeep)) {
    const decade = { start, end: start + 9 };
    if (start <= 2014 && decade.end >= 1950) jobs.push({ variable, experiment: 'historical', decade, scenario: 'ssp245' });
    if (decade.end >= 2015) for (const scenario of scenarios) jobs.push({ variable, experiment: scenario, decade, scenario });
  }
}

console.log(`GeoClimate · conjuntos NEX-GDDP-CMIP6 v${datasetVersion}: ${jobs.length} archivos (cada ${stride === 40 ? '10°' : '5°'}).`);
let written = 0;
for (const [n, job] of jobs.entries()) {
  const path = datasetPath({ ...job, year: job.decade.start, stride });
  const file = join(OUT, path);
  if (!args.force) {
    try {
      const existing = JSON.parse(await readFile(file, 'utf8'));
      if (existing.datasetVersion === datasetVersion) { console.log(`[${n + 1}/${jobs.length}] ${path}: ya existe, se omite.`); continue; }
    } catch { /* not built yet */ }
  }
  process.stdout.write(`[${n + 1}/${jobs.length}] ${path}: `);
  try {
    const dataset = await buildDataset({
      ...job,
      stride,
      datasetVersion,
      generatedAt: new Date().toISOString(),
      generator,
      isConnectivityError,
      fetchYear: year => getNexGddpGlobalYear({ variable: job.variable, year, scenario: job.scenario, stride }),
      onYear: (year, status) => process.stdout.write(status === 'ok' ? `${year} ` : `${year}✗ `)
    });
    if (!dataset) { console.log('sin datos, no se escribe.'); continue; }
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(dataset));
    written += 1;
    console.log('listo.');
  } catch (error) {
    console.log('\nSe detiene: sin conexión con NASA THREDDS. Vuelve a ejecutar el script para continuar.');
    console.log(error.message);
    break;
  }
}

// Manifest: every dataset file present in OUT.
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const out = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else if (entry.name.endsWith('.json') && entry.name !== 'manifest.json') out.push(full);
  }
  return out;
}
const files = {};
for (const full of await walk(OUT)) {
  const data = JSON.parse(await readFile(full, 'utf8'));
  if (data.format !== DATASET_FORMAT) continue;
  files[relative(OUT, full).split('\\').join('/')] = {
    variable: data.variable,
    experiment: data.experiment,
    stride: data.stride,
    years: Object.keys(data.years).map(Number),
    missingYears: Object.keys(data.missingYears || {}).map(Number),
    revisions: [...new Set(Object.values(data.years).map(year => year.revision))],
    datasetVersion: data.datasetVersion,
    generatedAt: data.generatedAt
  };
}
const versions = [...new Set(Object.values(files).map(file => file.datasetVersion))].sort();
await writeFile(join(OUT, 'manifest.json'), JSON.stringify({
  format: MANIFEST_FORMAT,
  schema: 1,
  datasetVersion: versions.at(-1) ?? null,
  generatedAt: new Date().toISOString(),
  generator,
  source: 'NASA NEX-GDDP-CMIP6, ACCESS-CM2 r1i1p1f1, THREDDS ds.nccs.nasa.gov',
  files
}, null, 1));
console.log(`Archivos nuevos: ${written}. Manifiesto con ${Object.keys(files).length} archivos.`);
