import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Leaf, PawPrint, X } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { GROUPS, commonName } from '../../biodiversity/model.js';
import { evaluateAll, summarizeOutcomes, OUTCOMES, ENGINE_RULES } from '../../ecosim/engine.js';
import { prepareRegion, peekPrepared, peekPartial, withCurrentTraits, DEFAULT_MAX_SPECIES } from '../../ecosim/prepare.js';
import { coverageAt, zoneForPoint, ZONE_RADII_KM, DEFAULT_ZONE_KM, OUTCOME_TEXT } from '../../ecosim/impact.js';
import { thermalLimits } from '../../biodiversity/sources/checklists.js';
import { nationalThreats, speciesCard } from '../../biodiversity/species.js';
import { regionPhotoIndex } from '../../biodiversity/sources/gbif.js';
import { createDownloadJob } from '../../services/downloadJob.js';
import useSessionState from '../../hooks/useSessionState.js';
import StatusMessage from '../ui/StatusMessage.jsx';
import DownloadProgress from '../biodiversity/DownloadProgress.jsx';
import SpeciesDetail from '../biodiversity/SpeciesDetail.jsx';
import { PhotoCredit } from '../biodiversity/SpeciesCard.jsx';
import { OUTCOME_LABELS, UNCERTAINTY_LABELS, LOCAL_CHANGE_NOTES } from './labels.js';

const PAGE = 30;
// Most severe first; 'insufficient' last.
const ORDER = ['incompatible', 'stress', 'outside', 'moderate', 'stable', 'insufficient'];

function Thumb({ item, photo }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const Icon = GROUPS[item.group]?.kingdom === 'flora' ? Leaf : PawPrint;
  if (!photo || failed) return <span className="eco-impact-thumb is-empty" role="img" aria-label={t('Sin fotografía con licencia abierta')}><Icon size={18} aria-hidden="true" /></span>;
  return <img className="eco-impact-thumb" src={photo.thumbUrl} alt={item.canonicalName} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

/** One line with the thermal information that the result rests on. */
function thermalLine(item, result, t, f) {
  const limit = item.evidence?.thermalLimit;
  if (limit?.usable && Number.isFinite(limit.ctmax)) return t('Límite medido (CTmax): {v} °C', { v: f(limit.ctmax) });
  const range = item.evidence?.envelope?.tmaxMean;
  if (result.evidenceKinds.includes('envelope') && range) return t('Registrada con máximas de {min}–{max} °C (mes más cálido)', { min: f(range.min), max: f(range.max) });
  return t('Sin datos térmicos suficientes');
}

export default function EcoImpactBody({ location, change, scenario, missingChange, onClose }) {
  const { t, tm, locale, intl } = useI18n();
  const f = useMemo(() => { const nf = new Intl.NumberFormat(intl, { maximumFractionDigits: 1 }); return v => nf.format(v); }, [intl]);
  const s = useMemo(() => { const nf = new Intl.NumberFormat(intl, { maximumFractionDigits: 1, signDisplay: 'exceptZero' }); return v => nf.format(v); }, [intl]);
  const lat = location?.latitude;
  const lon = location?.longitude;
  const [radius, setRadius] = useSessionState('sim:impact-radius', DEFAULT_ZONE_KM);
  const coverage = useMemo(() => coverageAt({ lat, lon }, location?.countryCode ?? null), [lat, lon, location?.countryCode]);
  const zone = useMemo(() => (coverage.available ? zoneForPoint({ lat, lon }, radius, coverage.country) : null), [coverage, lat, lon, radius]);

  const [data, setData] = useState({ status: 'idle' });
  const [progress, setProgress] = useState(null);
  const [jobProgress, setJobProgress] = useState(null);
  const [limits, setLimits] = useState(null);
  const [photos, setPhotos] = useState({});
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState(null);
  const controller = useRef(null);

  useEffect(() => { thermalLimits().then(setLimits).catch(() => setLimits(null)); }, []);

  // Data already prepared in this browser (lab or an earlier visit): no request.
  useEffect(() => {
    let active = true;
    setData({ status: 'idle' });
    setPhotos({});
    setShown(PAGE);
    if (!zone) return undefined;
    peekPrepared(zone)
      .then(stored => stored ?? peekPartial(zone))
      .then(stored => { if (active && stored) setData({ status: stored.complete === false ? 'partial' : 'ready', value: stored }); });
    return () => { active = false; controller.current?.abort(); };
  }, [zone]);

  // Photos recorded in the zone (two paged requests, low priority), once data exists.
  const hasData = Boolean(data.value?.species?.length);
  useEffect(() => {
    if (!zone || !hasData) return undefined;
    const c = new AbortController();
    regionPhotoIndex(zone, { signal: c.signal }).then(index => { if (!c.signal.aborted) setPhotos(index.photos); }).catch(() => {});
    return () => c.abort();
  }, [zone, hasData]);

  const prepare = () => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setData(prev => ({ status: 'loading', value: prev.value }));
    setProgress({ done: 0, total: 0 });
    const job = createDownloadJob({ label: 'impact' });
    job.subscribe(setJobProgress);
    let last = 0;
    let trailing = null;
    const onPartial = value => {
      const show = () => { last = Date.now(); trailing = null; if (!c.signal.aborted) setData({ status: 'loading', value }); };
      clearTimeout(trailing);
      if (Date.now() - last >= 600 || value.progress.done >= value.progress.total) show();
      else trailing = setTimeout(show, 600 - (Date.now() - last));
    };
    prepareRegion(zone, { signal: c.signal, job, onPartial, onProgress: (done, total) => setProgress({ done, total }) })
      .then(value => { clearTimeout(trailing); job.finish(value.complete ? 'done' : 'error'); if (!c.signal.aborted) setData({ status: value.complete ? 'ready' : 'partial', value }); })
      .catch(error => {
        clearTimeout(trailing);
        job.finish(error.name === 'AbortError' ? 'cancelled' : 'error');
        if (error.name === 'AbortError') return;
        setData(prev => (prev.value?.species?.length ? { status: 'partial', value: prev.value, error: error.message } : { status: 'error', error: error.message }));
      });
  };
  const stop = () => {
    controller.current?.abort();
    setData(prev => (prev.value?.species?.length ? { status: 'partial', value: { ...prev.value, complete: false } } : { status: 'idle' }));
  };

  // The sliders move freely; the evaluation follows with deferred values.
  const deferredChange = useDeferredValue(change);
  const rawItems = data.value?.species?.length ? data.value.species : null;
  const items = useMemo(() => (rawItems ? withCurrentTraits(rawItems, limits) : null), [rawItems, limits]);
  const baseline = data.value?.baseline;
  const results = useMemo(() => (items && deferredChange ? evaluateAll(items, baseline, deferredChange) : null), [items, baseline, deferredChange]);
  const counts = results ? summarizeOutcomes(results) : null;
  const groupsPresent = useMemo(() => [...new Set((items ?? []).map(item => item.group).filter(Boolean))], [items]);
  const visible = useMemo(() => {
    if (!items || !results) return [];
    return items
      .filter(item => (outcomeFilter === 'all' || results[item.id]?.outcome === outcomeFilter) && (groupFilter === 'all' || item.group === groupFilter))
      .sort((a, b) => ORDER.indexOf(results[a.id].outcome) - ORDER.indexOf(results[b.id].outcome) || b.recordsInRegion - a.recordsInRegion);
  }, [items, results, outcomeFilter, groupFilter]);
  const extreme = Math.abs(change?.dT ?? 0) > ENGINE_RULES.extremeDeltaT;

  const openSpecies = async item => {
    const result = results[item.id];
    const at = deferredChange;
    setOpen({ item, result, change: at, status: 'loading' });
    try {
      const threats = await nationalThreats(zone).catch(() => null);
      const card = await speciesCard(item.key, zone, { threats, limits });
      setOpen({ item, result, change: at, card, threats, status: 'ready' });
    } catch (error) {
      setOpen({ item, result, status: 'error', error: error.message });
    }
  };

  const label = item => commonName(item, locale);

  if (!coverage.available) {
    return (
      <div className="eco-impact-body">
        <StatusMessage kind="warning">{coverage.reason === 'coming-soon'
          ? t('Próximamente: la biblioteca de especies todavía no cubre este país. Por ahora solo Colombia.')
          : t('La biblioteca de especies cubre por ahora Colombia. Elige un punto dentro del país para explorar el impacto ecológico.')}</StatusMessage>
        <button type="button" className="text-button" onClick={onClose}>{t('Cerrar el panel')}</button>
      </div>
    );
  }

  return (
    <div className="eco-impact-body">
      <div className="eco-impact-zone">
        <span className="field-label" id="impact-radius-label">{t('Zona de especies alrededor del punto')}</span>
        <div className="segmented segmented-full segmented-quiet" role="radiogroup" aria-labelledby="impact-radius-label">
          {ZONE_RADII_KM.map(km => <button key={km} type="button" role="radio" aria-checked={radius === km} onClick={() => setRadius(km)}>{t('{km} km', { km })}</button>)}
        </div>
        <p className="fine-print">{t(zone.name)}. {t('Las especies son las {n} con más registros en GBIF dentro de la zona, más las de la zona con datos térmicos documentados; el clima de referencia es el del punto.', { n: DEFAULT_MAX_SPECIES })}{coverage.basis === 'bbox' ? ` ${t('Cerca de una frontera, la zona puede incluir registros del país vecino.')}` : ''}</p>
      </div>

      {change ? (
        <div className="eco-impact-change">
          <p><b>{t('Cambio local aplicado')}:</b> {t('ΔT {dT} °C', { dT: s(change.dT) })}{change.dRH ? ` · ${t('ΔHR {dRH} puntos', { dRH: s(change.dRH) })}` : ''} <span className="eco-info-kind">{t('Hipotético')}</span></p>
          {scenario && <p className="fine-print">{scenario}</p>}
          <ul className="eco-plain fine-print">{(change.notes ?? []).map(code => <li key={code}>{t(LOCAL_CHANGE_NOTES[code] ?? code)}</li>)}</ul>
          {extreme && <StatusMessage kind="warning">{t(UNCERTAINTY_LABELS['extreme-scenario'])}</StatusMessage>}
        </div>
      ) : <StatusMessage>{missingChange ?? t('Esperando la temperatura de referencia del lugar para calcular el cambio local…')}</StatusMessage>}

      {data.status !== 'ready' && (
        <div className="eco-impact-prepare">
          {data.status === 'idle' && <p className="fine-print">{t('Los datos de la zona se descargan una vez (GBIF, NASA, datos térmicos documentados) y se guardan en este navegador; después, mover los controles no hace nuevas consultas.')}</p>}
          {data.status === 'loading' && <StatusMessage progress={progress?.total ? Math.round(progress.done / progress.total * 100) : null}>{progress?.total ? t('Preparando: {done} de {total} especies…', progress) : t('Leyendo la zona…')}</StatusMessage>}
          {data.status === 'loading' && <DownloadProgress progress={jobProgress} />}
          {data.status === 'partial' && <StatusMessage kind="warning">{t('Preparación incompleta: {done} de {total} especies listas.', data.value.progress ?? { done: data.value.species.length, total: DEFAULT_MAX_SPECIES })} {data.error ? tm(data.error) : ''}</StatusMessage>}
          {data.status === 'error' && <StatusMessage kind="error">{t('No se pudo preparar la zona: {message}', { message: tm(data.error) })}</StatusMessage>}
          {data.status === 'loading'
            ? <button type="button" className="secondary-button" onClick={stop}>{t('Detener (lo preparado se conserva)')}</button>
            : <button type="button" className="primary-button" onClick={prepare}>{data.status === 'partial' ? t('Continuar la preparación') : t('Preparar datos de la zona')}</button>}
        </div>
      )}

      {results && (
        <>
          {!baseline?.absolute && <p className="fine-print">{t('Sin temperatura absoluta del lugar (NASA NEX-GDDP-CMIP6): los límites fisiológicos no se aplican en esta zona.')}</p>}
          <div className="eco-impact-counts" role="group" aria-label={t('Filtrar por resultado')}>
            {OUTCOMES.map(outcome => (
              <button key={outcome} type="button" className={`eco-impact-count eco-outcome-${outcome}`} aria-pressed={outcomeFilter === outcome} onClick={() => { setOutcomeFilter(prev => (prev === outcome ? 'all' : outcome)); setShown(PAGE); }}>
                <b>{counts[outcome]}</b><span>{t(OUTCOME_LABELS[outcome])}</span>
              </button>
            ))}
          </div>
          <label className="field eco-select" htmlFor="impact-group">
            <span className="field-label">{t('Grupo taxonómico')}</span>
            <select id="impact-group" className="text-input" value={groupFilter} onChange={e => { setGroupFilter(e.target.value); setShown(PAGE); }}>
              <option value="all">{t('Todos los grupos')}</option>
              {groupsPresent.map(id => <option key={id} value={id}>{t(GROUPS[id]?.label ?? 'Otros')}</option>)}
            </select>
          </label>
          <p className="fine-print" aria-live="polite">{t('{n} de {total} especies', { n: visible.length, total: items.length })}{outcomeFilter !== 'all' ? ` · ${t(OUTCOME_TEXT[outcomeFilter].label)}` : ''}</p>

          <ul className="eco-impact-list">
            {visible.slice(0, shown).map(item => {
              const result = results[item.id];
              const name = label(item);
              const photo = photos[item.key];
              return (
                <li key={item.id} className="eco-impact-row">
                  <Thumb item={item} photo={photo} />
                  <div className="eco-impact-main">
                    <button type="button" className="eco-impact-open" onClick={() => openSpecies(item)}>
                      <span className="eco-impact-name">{name ?? <i>{item.canonicalName}</i>}</span>
                      {name && <i className="eco-small eco-muted">{item.canonicalName}</i>}
                    </button>
                    <span className={`eco-state eco-outcome-${result.outcome}`}>{t(OUTCOME_LABELS[result.outcome])}</span>
                    <span className="eco-small eco-muted eco-block">{thermalLine(item, result, t, f)} · {t(GROUPS[item.group]?.label ?? 'Otros')}{item.includedFor === 'thermal-traits' ? ` · ${t('incluida por sus datos térmicos')}` : ''}</span>
                    {photo && <span className="eco-small eco-block"><PhotoCredit photo={photo} /></span>}
                  </div>
                </li>
              );
            })}
          </ul>
          {visible.length > shown && <button type="button" className="secondary-button" onClick={() => setShown(n => n + PAGE)}>{t('Mostrar {n} más', { n: Math.min(PAGE, visible.length - shown) })}</button>}

          <details className="source-method">
            <summary>{t('Cómo se evalúa y fuentes')}</summary>
            <div>
              <ul className="rules-list">
                <li>{t('El cambio local del escenario se suma al clima de referencia del punto: NASA NEX-GDDP-CMIP6 histórico corregido de sesgo (2005–2014) para comparar con límites medidos, y NASA POWER (2001–2025) para comparar con los intervalos donde se ha registrado cada especie.')}</li>
                <li>{t('Límites medidos en laboratorio: GlobTherm (CC0) y las curvas de rendimiento de Buckley, Huey y Kingsolver (2022, CC0). La temperatura habitual de un lugar nunca se usa como límite.')}</li>
                <li>{t('Intervalos de registro: coordenadas de GBIF (incluye SiB Colombia e iNaturalist) sobre la rejilla climática; describen dónde se ha registrado la especie, no lo que tolera.')}</li>
                <li>{t('Cambios menores que {tol} °C no cruzan ningún umbral. Más de {ext} °C se marca como escenario extremo y se evalúa especie por especie.', { tol: f(ENGINE_RULES.baselineTolerance), ext: ENGINE_RULES.extremeDeltaT })}</li>
                <li>{t('Fotos: registros con licencia abierta en GBIF; cada una muestra su autor y licencia.')}</li>
              </ul>
              <p>{t('Detalle del método en docs/LABORATORIO-ECOLOGICO.md.')}</p>
            </div>
          </details>
        </>
      )}

      <button type="button" className="text-button" onClick={onClose}><X size={14} aria-hidden="true" /> {t('Cerrar el panel')}</button>

      {open?.status === 'loading' && <StatusMessage>{t('Abriendo la ficha…')}</StatusMessage>}
      {open?.status === 'error' && <StatusMessage kind="error">{t('No se pudo abrir la ficha: {message}', { message: tm(open.error) })}</StatusMessage>}
      {open?.status === 'ready' && (
        <SpeciesDetail
          species={open.card}
          region={zone}
          context={{ threats: open.threats, limits }}
          onClose={() => setOpen(null)}
          impact={{ result: open.result, change: open.change, zone, item: open.item, entry: limits?.index.get(open.item.key) ?? null, baseline, envelope: open.item.evidence?.envelope ?? null }}
        />
      )}
    </div>
  );
}
