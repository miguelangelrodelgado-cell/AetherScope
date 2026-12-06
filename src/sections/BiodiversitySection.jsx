import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bird, Search } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { regionById } from '../coverage/coverage.js';
import { ecosystemById, ECOSYSTEM_SOURCES } from '../coverage/ecosystems.js';
import { GROUPS, FAUNA_GROUPS, FLORA_GROUPS } from '../biodiversity/model.js';
import { regionList, searchInList, speciesCard, speciesPhoto, thermalLimits, PAGE_SIZE } from '../biodiversity/species.js';
import { regionPhotoIndex, speciesByKey } from '../biodiversity/sources/gbif.js';
import { plantCatalogueEntry } from '../biodiversity/sources/checklists.js';
import { isVascularPlant, REGION_DATA_RULES } from '../biodiversity/model.js';
import { createDownloadJob, runPool } from '../services/downloadJob.js';
import DownloadProgress from '../components/biodiversity/DownloadProgress.jsx';
import StoragePanel from '../components/biodiversity/StoragePanel.jsx';
import useSessionState from '../hooks/useSessionState.js';
import RegionPicker from '../components/biodiversity/RegionPicker.jsx';
import SpeciesCard from '../components/biodiversity/SpeciesCard.jsx';
import SpeciesDetail from '../components/biodiversity/SpeciesDetail.jsx';
import StatusMessage from '../components/ui/StatusMessage.jsx';

const GROUP_FILTERS = ['all', 'fauna', ...FAUNA_GROUPS.filter(id => id !== 'otherAnimals'), 'flora', ...FLORA_GROUPS.filter(id => id !== 'otherPlants')];
// Plant filters that need the Catálogo de Plantas y Líquenes de Colombia, one
// species at a time: reviewed progressively, most recorded species first.
const PLANT_FILTERS = [
  { id: 'all', label: 'Todas las plantas' },
  { id: 'trees', label: 'Árboles (forma de vida en el Catálogo de Plantas de Colombia)' },
  { id: 'native', label: 'Nativas de Colombia (según el Catálogo)' }
];
const PLANT_REVIEW_CHUNK = 60;
const EMPTY = [];
const PLANT_GROUPS = new Set(['flora', 'plants', 'orchids', 'ferns']);
const GROUP_FILTER_LABEL = { all: 'Fauna y flora', fauna: 'Toda la fauna', flora: 'Toda la flora' };
const CONSERVATION_FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'national-threatened', label: 'Amenazadas en Colombia (Res. 0126/2024)' },
  { id: 'iucn-threatened', label: 'Amenazadas a nivel global (UICN CR, EN, VU)' }
];

/**
 * Cards of one page (0.24): names and categories first (high priority, 4 at
 * a time); photos afterwards in their own low-priority lane, taken first
 * from the region's photo index. Real counters in `progress` and `photoProgress`.
 */
function usePageCards(items, page, region, context, photoIndex) {
  const [cards, setCards] = useState({});
  const [photos, setPhotos] = useState({});
  const [progress, setProgress] = useState(null);
  const [photoProgress, setPhotoProgress] = useState(null);
  // Keyed by the species on the page, not by the array identity: a list that
  // grows (plant review) does not reload the cards already shown.
  const sliceKey = items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(item => item.key).join(',');
  useEffect(() => {
    if (!context) return undefined;
    const controller = new AbortController();
    const slice = items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    setCards(prev => Object.fromEntries(Object.entries(prev).filter(([key, card]) => card.species && slice.some(item => String(item.key) === key))));
    const job = createDownloadJob({ label: 'cards' });
    const unsubscribe = job.subscribe(setProgress);
    const started = Date.now();
    job.request(slice.length);
    runPool(slice, async item => {
      try {
        const species = await speciesCard(item.key, region, { ...context, signal: controller.signal });
        const fromCache = species.checkedAt < started;
        job.receive(1, { cached: fromCache });
        job.process();
        if (!fromCache) job.store();
        if (!controller.signal.aborted) setCards(prev => ({ ...prev, [item.key]: { species } }));
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        job.fail(error);
        if (!controller.signal.aborted) setCards(prev => ({ ...prev, [item.key]: { error: error.message } }));
      }
    }, { concurrency: 4, signal: controller.signal })
      .then(() => job.finish('done'))
      .catch(() => job.finish('cancelled'));
    return () => { controller.abort(); unsubscribe(); };
  }, [sliceKey, region, context]); // eslint-disable-line react-hooks/exhaustive-deps

  // Photos: wait for the region index (one or two requests) so species it
  // covers are not asked one by one; then the rest, low priority. Each species
  // is asked once per page: new cards add to the queue without restarting it.
  const ready = Object.values(cards).filter(c => c.species).map(c => c.species);
  const readyKey = ready.map(s => s.keys.gbif).join(',');
  const photoCtl = useRef(null);
  const requested = useRef(new Set());
  const photoJob = useRef(null);
  useEffect(() => {
    photoCtl.current = new AbortController();
    requested.current = new Set();
    photoJob.current = null;
    setPhotos({});
    setPhotoProgress(null);
    return () => photoCtl.current.abort();
  }, [sliceKey, region]);
  // Photos start once the text of the page is in: names and categories get the
  // whole bandwidth first (photo searches took 4–40 s on GBIF, measured).
  const textDone = progress && progress.state !== 'running';
  useEffect(() => {
    if (!textDone || !photoIndex || photoIndex.status === 'loading' || !photoCtl.current) return;
    const todo = ready.filter(sp => !requested.current.has(sp.keys.gbif));
    if (!todo.length) return;
    todo.forEach(sp => requested.current.add(sp.keys.gbif));
    const signal = photoCtl.current.signal;
    if (!photoJob.current) { photoJob.current = createDownloadJob({ label: 'photos' }); photoJob.current.subscribe(setPhotoProgress); }
    const job = photoJob.current;
    job.request(todo.length);
    runPool(todo, async sp => {
      try {
        const photo = await speciesPhoto(sp, region, { regionIndex: photoIndex.value, signal });
        job.receive(1, { cached: photo?.scope === 'region' });
        job.process();
        if (!signal.aborted) setPhotos(prev => ({ ...prev, [sp.keys.gbif]: photo }));
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        job.fail(error);
        if (!signal.aborted) setPhotos(prev => ({ ...prev, [sp.keys.gbif]: null }));
      }
    }, { concurrency: 2, signal })
      .then(() => { if (job.snapshot().pending === 0) job.finish('done'); })
      .catch(() => {});
  }, [readyKey, photoIndex?.status, textDone]); // eslint-disable-line react-hooks/exhaustive-deps

  return { cards, photos, progress, photoProgress };
}

/** Photos recorded in the region, indexed by species (one or two requests per region). */
function useRegionPhotoIndex(region) {
  const [index, setIndex] = useState({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    setIndex({ status: 'loading' });
    regionPhotoIndex(region, { signal: controller.signal })
      .then(value => setIndex({ status: 'ready', value }))
      .catch(error => { if (error.name !== 'AbortError') setIndex({ status: 'error', value: null, error: error.message }); });
    return () => controller.abort();
  }, [region]);
  return index;
}

/**
 * Progressive review of the plants of the list against the Catálogo de
 * Plantas de Colombia (trees / natives). Reviews PLANT_REVIEW_CHUNK species
 * at a time, most recorded first; every answer is stored, so a review that is
 * interrupted (or reopened later) continues where it stopped.
 */
function usePlantReview(items, mode, region) {
  const [state, setState] = useState({ matches: [], reviewed: 0, notInCatalogue: 0, failed: 0, target: PLANT_REVIEW_CHUNK, running: false });
  const [progress, setProgress] = useState(null);
  const target = state.target;
  useEffect(() => { setState({ matches: [], reviewed: 0, notInCatalogue: 0, failed: 0, target: PLANT_REVIEW_CHUNK, running: false }); }, [items, mode]);
  useEffect(() => {
    if (mode === 'all' || region.country !== 'CO') return undefined;
    const controller = new AbortController();
    const slice = items.slice(0, target);
    const job = createDownloadJob({ label: 'plants' });
    const unsubscribe = job.subscribe(setProgress);
    job.request(slice.length);
    setState(prev => ({ ...prev, running: true }));
    const results = new Array(slice.length);
    runPool(slice, async (item, index) => {
      try {
        const taxon = await speciesByKey(item.key, { signal: controller.signal });
        if (!isVascularPlant(taxon.group)) { results[index] = { skip: true }; job.receive(); job.process(); return; }
        const entry = await plantCatalogueEntry(taxon.canonicalName, { signal: controller.signal });
        job.receive(); job.process();
        results[index] = { item, entry };
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        job.fail(error);
        results[index] = { failed: true };
      }
    }, { concurrency: 3, signal: controller.signal, onSettled: () => {
      const done = results.filter(Boolean);
      setState(prev => ({
        ...prev,
        reviewed: done.length,
        notInCatalogue: done.filter(r => r.item && !r.entry).length,
        failed: done.filter(r => r.failed).length,
        matches: results.filter(r => r?.entry && (mode === 'trees' ? r.entry.isTree : r.entry.native === true)).map(r => r.item)
      }));
    } })
      .then(() => { job.finish('done'); setState(prev => ({ ...prev, running: false })); })
      .catch(() => job.finish('cancelled'));
    return () => { controller.abort(); unsubscribe(); };
  }, [items, mode, target, region]);
  const more = () => setState(prev => ({ ...prev, target: prev.target + PLANT_REVIEW_CHUNK }));
  return { ...state, progress, more, total: items.length };
}

export default function BiodiversitySection() {
  const { t, tm, intl } = useI18n();
  const [regionId, setRegionId] = useSessionState('bio:region-id', 'co-la-loma');
  const [customRegion, setCustomRegion] = useSessionState('bio:region', null);
  const region = customRegion ?? regionById(regionId);
  const [group, setGroup] = useSessionState('bio:group', 'all');
  const [conservation, setConservation] = useSessionState('bio:conservation', 'all');
  const [plantFilter, setPlantFilter] = useSessionState('bio:plants', 'all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [list, setList] = useState({ status: 'loading' });
  const [filtered, setFiltered] = useState(null);
  const [limits, setLimits] = useState(null);
  const [open, setOpen] = useState(null);
  const headingRef = useRef(null);
  const n = value => new Intl.NumberFormat(intl).format(value);

  useEffect(() => { thermalLimits().then(setLimits).catch(() => setLimits({ index: new Map() })); }, []);

  useEffect(() => {
    const controller = new AbortController();
    setList({ status: 'loading' });
    setPage(0);
    regionList(region, { group, conservation, signal: controller.signal })
      .then(result => setList({ status: 'ready', ...result }))
      .catch(error => { if (error.name !== 'AbortError') setList({ status: 'error', error: error.message }); });
    return () => controller.abort();
  }, [region, group, conservation]);

  // Name search (scientific or common) among the region's species.
  useEffect(() => {
    if (list.status !== 'ready' || query.trim().length < 3) { setFiltered(null); return undefined; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchInList(list.items, query, { signal: controller.signal })
        .then(items => { setFiltered(items); setPage(0); })
        .catch(error => { if (error.name !== 'AbortError') setFiltered([]); });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, list]);

  const baseItems = useMemo(() => filtered ?? (list.status === 'ready' ? list.items : EMPTY), [filtered, list]);
  const plantMode = PLANT_GROUPS.has(group) && region.country === 'CO' ? plantFilter : 'all';
  const review = usePlantReview(baseItems, plantMode, region);
  const items = plantMode === 'all' ? baseItems : review.matches;
  const context = useMemo(() => (list.status === 'ready' && limits ? { threats: list.threats, limits } : null), [list, limits]);
  const photoIndex = useRegionPhotoIndex(region);
  const { cards, photos, progress, photoProgress } = usePageCards(items, page, region, context, photoIndex);
  const fewData = list.status === 'ready' && list.totalRecords < REGION_DATA_RULES.minRecords;
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));

  const changeRegion = next => {
    if (regionById(next.id)) { setRegionId(next.id); setCustomRegion(null); } else setCustomRegion(next);
  };
  const goToPage = next => { setPage(next); headingRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); };

  return (
    <div className="eco-page">
      <header className="eco-head">
        <div className="eco-heading">
          <Bird className="panel-icon" size={22} aria-hidden="true" />
          <div>
            <h2>{t('Biodiversidad y riesgo ambiental')}</h2>
            <p className="eco-lede">{t('Fauna y flora registradas en Colombia según fuentes abiertas: registros de GBIF y SiB Colombia, la lista oficial de especies amenazadas (Resolución 0126 de 2024) y la Lista Roja de la UICN. Empieza en La Loma y El Paso (Cesar); puedes consultar cualquier departamento o municipio del país.')}</p>
          </div>
        </div>
      </header>

      <RegionPicker region={region} onChange={changeRegion} idPrefix="bio" />

      {region.ecosystems.length > 0 && (
        <aside className="eco-ecosystem">
          {region.ecosystems.map(id => {
            const eco = ecosystemById(id);
            return (
              <div key={id}>
                <b>{t(eco.name)}</b> — {t(eco.summary)} {t(eco.status)}
                <span className="fine-print"> {eco.sources.map(s => ECOSYSTEM_SOURCES[s].citation).join(' ')}</span>
              </div>
            );
          })}
        </aside>
      )}

      <div className="eco-filters">
        <div className="news-chips" role="radiogroup" aria-label={t('Grupo biológico')}>
          {GROUP_FILTERS.map(id => (
            <button key={id} type="button" role="radio" aria-checked={group === id} onClick={() => setGroup(id)}>
              {t(GROUP_FILTER_LABEL[id] ?? GROUPS[id].label)}
            </button>
          ))}
        </div>
        <div className="eco-filter-row">
          <label className="field eco-select" htmlFor="bio-conservation">
            <span className="field-label">{t('Conservación')}</span>
            <select id="bio-conservation" className="text-input" value={conservation} onChange={event => setConservation(event.target.value)}>
              {CONSERVATION_FILTERS.map(f => <option key={f.id} value={f.id}>{t(f.label)}</option>)}
            </select>
          </label>
          {PLANT_GROUPS.has(group) && region.country === 'CO' && (
            <label className="field eco-select" htmlFor="bio-plants">
              <span className="field-label">{t('Plantas')}</span>
              <select id="bio-plants" className="text-input" value={plantFilter} onChange={event => { setPlantFilter(event.target.value); setPage(0); }}>
                {PLANT_FILTERS.map(f => <option key={f.id} value={f.id}>{t(f.label)}</option>)}
              </select>
            </label>
          )}
          <label className="field eco-search" htmlFor="bio-search">
            <span className="field-label">{t('Buscar por nombre')}</span>
            <span className="eco-search-box">
              <Search size={15} aria-hidden="true" />
              <input id="bio-search" className="text-input" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('Nombre científico o común (mín. 3 letras)')} />
            </span>
          </label>
        </div>
        <p className="fine-print">{t('Árboles y plantas nativas: se revisan especie por especie en el Catálogo de Plantas y Líquenes de Colombia, empezando por las de más registros. El Catálogo no indica endemismo, así que no hay filtro de especies endémicas.')}</p>
      </div>

      <h3 className="eco-results-title" ref={headingRef}>
        {list.status === 'ready'
          ? t('{n} especies con registros en {region}', { n: n(items.length), region: t(region.name) })
          : t('Especies registradas')}
      </h3>
      {list.status === 'loading' && <StatusMessage>{t('Consultando GBIF…')}</StatusMessage>}
      {list.status === 'error' && <StatusMessage kind="error">{t('No se pudo consultar GBIF: {message}', { message: tm(list.error) })}</StatusMessage>}
      {list.status === 'ready' && (
        <p className="fine-print">
          {t('{records} registros de GBIF en la zona (sin problemas geoespaciales conocidos). Ordenadas por número de registros.', { records: n(list.totalRecords) })}
          {list.truncated && ` ${t('Se muestran las 3000 especies con más registros.')}`}
          {conservation === 'national-threatened' && !list.threats && ` ${t('No hay lista nacional integrada para este país.')}`}
        </p>
      )}
      {fewData && <StatusMessage kind="warning">{t('Esta zona tiene pocos registros en GBIF ({records}). La lista puede no representar su biodiversidad real; prueba con el departamento completo.', { records: n(list.totalRecords) })}</StatusMessage>}
      {plantMode !== 'all' && list.status === 'ready' && (
        <div className="eco-review">
          <p className="fine-print">{t('Revisadas {reviewed} de {total} especies de la lista en el Catálogo: {found} {kind}; {missing} sin entrada en el Catálogo; {failed} con error.', { reviewed: n(review.reviewed), total: n(review.total), found: n(review.matches.length), kind: plantMode === 'trees' ? t('árboles') : t('nativas'), missing: n(review.notInCatalogue), failed: n(review.failed) })}</p>
          <DownloadProgress progress={review.progress} />
          {!review.running && review.reviewed < review.total && <button type="button" className="secondary-button" onClick={review.more}>{t('Revisar {n} especies más', { n: Math.min(PLANT_REVIEW_CHUNK, review.total - review.reviewed) })}</button>}
        </div>
      )}
      {list.status === 'ready' && <DownloadProgress progress={progress} photos={photoProgress} photoIndex={photoIndex} />}
      {list.status === 'ready' && items.length === 0 && !(plantMode !== 'all' && review.running) && <p className="eco-muted">{query.trim().length >= 3 ? t('Ninguna especie de la zona coincide con la búsqueda.') : t('No hay especies con registros que cumplan estos filtros en esta zona.')}</p>}

      <ul className="eco-grid">
        {items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(item => (
          <SpeciesCard key={item.key} species={cards[item.key]?.species} photo={photos[item.key]} photoPending={!(item.key in photos)} error={cards[item.key]?.error && t('No se pudo cargar esta especie.')} loading={!cards[item.key]?.species && !cards[item.key]?.error} count={item.count} onOpen={setOpen} />
        ))}
      </ul>

      {pages > 1 && (
        <nav className="eco-pager" aria-label={t('Páginas')}>
          <button type="button" className="secondary-button" disabled={page === 0} onClick={() => goToPage(page - 1)}>{t('Anterior')}</button>
          <span>{t('Página {page} de {pages}', { page: page + 1, pages })}</span>
          <button type="button" className="secondary-button" disabled={page >= pages - 1} onClick={() => goToPage(page + 1)}>{t('Siguiente')}</button>
        </nav>
      )}

      <footer className="eco-sources fine-print">
        <p>{t('Fuentes: GBIF.org (incluye los datos publicados por SiB Colombia e iNaturalist); MinAmbiente, Resolución 0126 de 2024 (SiB Colombia, CC0); UICN, Lista Roja (vía GBIF, uso no comercial); iNaturalist (nombres y fotos con licencia abierta); GlobTherm (CC0). Las fotos muestran su autor y licencia. Detalle en docs/BIODIVERSIDAD.md.')}</p>
        <p>{t('Una observación registrada no prueba que la especie viva hoy en la zona, y la ausencia de registros no prueba que no esté.')}</p>
        <StoragePanel />
      </footer>

      {open && <SpeciesDetail species={open} region={region} context={{ ...context, regionIndex: photoIndex.value }} onClose={() => setOpen(null)} />}
    </div>
  );
}

