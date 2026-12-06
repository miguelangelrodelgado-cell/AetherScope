import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { GROUPS, commonName } from '../../biodiversity/model.js';
import { speciesDetail } from '../../biodiversity/species.js';
import { regionQuery } from '../../coverage/coverage.js';
import { ecosystemById, ECOSYSTEM_SOURCES } from '../../coverage/ecosystems.js';
import { CategoryBadge, SpeciesPhoto, CATEGORY_LABELS } from './SpeciesCard.jsx';
import StatusMessage from '../ui/StatusMessage.jsx';
import ThermalInfo from '../ecosim/ThermalInfo.jsx';
import SpeciesImpact from '../ecosim/SpeciesImpact.jsx';

const CONFIDENCE_LABEL = { high: 'Alta', medium: 'Media', low: 'Baja' };
export const ESTABLISHMENT = { NATIVE: 'nativa', INTRODUCED: 'introducida', NATURALISED: 'naturalizada', INVASIVE: 'invasora', MANAGED: 'cultivada o manejada', UNCERTAIN: 'origen incierto' };
export const MEDIUM = { terrestrial: 'terrestre', freshwater: 'agua dulce', marine: 'marino' };

function gbifSearchUrl(key, region) {
  const params = new URLSearchParams({ taxon_key: String(key), ...Object.fromEntries(Object.entries(regionQuery(region)).map(([k, v]) => [k === 'gadmGid' ? 'gadm_gid' : 'geo_distance', v])) });
  return `https://www.gbif.org/occurrence/search?${params}`;
}

/** Full species sheet in a dialog. */
export default function SpeciesDetail({ species: initial, region, context, onClose, impact = null }) {
  const { t, tm, locale, intl } = useI18n();
  const [species, setSpecies] = useState(initial);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const dialog = useRef(null);
  const n = value => new Intl.NumberFormat(intl).format(value);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal?.();
    const controller = new AbortController();
    speciesDetail(initial.keys.gbif, region, { ...context, locale, signal: controller.signal })
      .then(full => { setSpecies(full); setStatus('ready'); })
      .catch(e => { if (e.name !== 'AbortError') { setError(e.message); setStatus('error'); } });
    return () => controller.abort();
  }, [initial.keys.gbif, region.id, locale]); // eslint-disable-line react-hooks/exhaustive-deps

  const date = value => (value ? new Intl.DateTimeFormat(intl, { dateStyle: 'medium' }).format(new Date(value)) : null);

  const records = species.records;
  const limit = species.climateEvidence.find(e => e.kind === 'thermal-limit');
  const name = commonName(species, locale);

  return (
    <dialog ref={dialog} className="eco-dialog" aria-labelledby="eco-detail-title" onClose={onClose} onCancel={onClose}>
      <div className="eco-dialog-head">
        <div>
          <h2 id="eco-detail-title">{name ?? <i>{species.canonicalName}</i>}</h2>
          {name && <p className="eco-sci"><i>{species.scientificName}</i></p>}
        </div>
        <button type="button" className="icon-button" onClick={() => dialog.current?.close()} aria-label={t('Cerrar')}><X size={18} /></button>
      </div>
      <div className="eco-dialog-body">
        <SpeciesPhoto species={species} size="detail" />
        {impact && <SpeciesImpact impact={impact} />}
        {status === 'loading' && <StatusMessage>{t('Cargando la ficha completa…')}</StatusMessage>}
        {status === 'error' && <StatusMessage kind="error">{t('No se pudo completar la ficha: {message}', { message: tm(error) })}</StatusMessage>}

        <section className="eco-sheet">
          <h3>{t('Identificación')}</h3>
          <dl className="eco-dl">
            <dt>{t('Identificador taxonómico')}</dt><dd><a href={`https://www.gbif.org/species/${species.keys.gbif}`} target="_blank" rel="noreferrer">GBIF {species.keys.gbif} <ExternalLink size={12} aria-hidden="true" /></a>{species.keys.inaturalist && <> · <a href={`https://www.inaturalist.org/taxa/${species.keys.inaturalist}`} target="_blank" rel="noreferrer">iNaturalist {species.keys.inaturalist}</a></>}</dd>
            <dt>{t('Grupo biológico')}</dt><dd>{t(GROUPS[species.group]?.label ?? 'Otros')}</dd>
            <dt>{t('Clasificación')}</dt><dd>{['kingdom', 'phylum', 'class', 'order', 'family', 'genus'].map(rank => species.taxonomy[rank]).filter(Boolean).join(' › ')}</dd>
            {species.authorship && <><dt>{t('Autoría del nombre')}</dt><dd>{species.authorship}</dd></>}
            <dt>{t('Nombre común (español)')}</dt><dd>{species.commonNames.es.length ? species.commonNames.es.slice(0, 4).map(c => c.name).join(', ') : <span className="eco-muted">{t('No disponible en las fuentes integradas')}</span>}</dd>
            <dt>{t('Nombre común (inglés)')}</dt><dd>{species.commonNames.en.length ? species.commonNames.en.slice(0, 4).map(c => c.name).join(', ') : <span className="eco-muted">{t('No disponible en las fuentes integradas')}</span>}</dd>
          </dl>
        </section>

        <section className="eco-sheet">
          <h3>{t('Descripción general')}</h3>
          {species.description ? (
            <>
              <p className="eco-description">{species.description.text}</p>
              <p className="fine-print">{t('Información general de la especie, no de la zona. Resumen de Wikipedia (licencia CC BY-SA), obtenido a través de iNaturalist.')} {species.description.wikipediaUrl && <><a href={species.description.wikipediaUrl} target="_blank" rel="noreferrer">Wikipedia</a> · </>}<a href={species.description.inaturalistUrl} target="_blank" rel="noreferrer">iNaturalist</a></p>
            </>
          ) : status === 'loading' ? <p className="eco-muted">{t('Cargando…')}</p> : <p className="eco-muted">{t('No disponible en las fuentes integradas')}</p>}
        </section>

        <section className="eco-sheet">
          <h3>{t('Estado de conservación')}</h3>
          {species.conservation.length ? (
            <ul className="eco-plain">
              {species.conservation.map(entry => (
                <li key={entry.scope}><CategoryBadge entry={entry} /> <span className="eco-small">{entry.authority}{entry.scope === 'national' ? ` · ${t('publicada en {year}', { year: 2024 })}` : species.checkedAt ? ` · ${t('consultada el {date}', { date: date(species.checkedAt) })}` : ''}{entry.url && <> · <a href={entry.url} target="_blank" rel="noreferrer">{t('fuente')}</a></>}</span></li>
              ))}
            </ul>
          ) : <p className="eco-muted">{t('Sin categoría de conservación en las fuentes integradas (Resolución 0126 de 2024 y Lista Roja de la UICN vía GBIF). No significa que la especie no esté amenazada.')}</p>}
          <p className="fine-print">{t('La categoría nacional (MinAmbiente) y la global (UICN) se evalúan por separado y pueden no coincidir. Una categoría de amenaza no es una predicción de impacto climático.')}</p>
        </section>

        <section className="eco-sheet">
          <h3>{t('Registros en la zona')}</h3>
          {records ? (
            <>
              <dl className="eco-dl">
                <dt>{t('Registros')}</dt><dd>{n(records.total)}</dd>
                <dt>{t('Observaciones registradas')}</dt><dd>{n(records.observation)}</dd>
                <dt>{t('Presencia confirmada con ejemplar de colección')}</dt><dd>{n(records.specimen)}</dd>
                {records.other > 0 && <><dt>{t('Tipo de registro no indicado')}</dt><dd>{n(records.other)}</dd></>}
                <dt>{t('Años de los registros')}</dt><dd>{records.firstYear ? `${records.firstYear}–${records.lastYear}` : t('sin año')}</dd>
                <dt>{t('Conjuntos de datos')}</dt><dd>{records.datasets ?? '—'}</dd>
                <dt>{t('Confianza de los datos')}</dt><dd><span className={`eco-conf eco-conf-${species.confidence.level}`}>{t(CONFIDENCE_LABEL[species.confidence.level])}</span>{species.confidence.reasons.length > 0 && <span className="eco-small"> — {species.confidence.reasons.map(r => t(r.key, r.params)).join('; ')}</span>}</dd>
              </dl>
              <p className="fine-print"><a href={gbifSearchUrl(species.keys.gbif, region)} target="_blank" rel="noreferrer">{t('Ver los registros, su fecha y su procedencia en GBIF')} <ExternalLink size={12} aria-hidden="true" /></a></p>
            </>
          ) : status === 'ready' && <p className="eco-muted">{t('No se pudieron leer los registros.')}</p>}
        </section>

        <section className="eco-sheet">
          <h3>{t('Distribución')}</h3>
          <dl className="eco-dl">
            <dt>{t('Observación registrada')}</dt><dd>{t('Registros de GBIF en la zona (arriba).')}</dd>
            <dt>{t('Distribución documentada')}</dt>
            <dd>{species.distribution.documented
              ? <>{species.distribution.documented.areas.join(', ') || '—'}{species.distribution.documented.elevation && <> · {species.distribution.documented.elevation.min}–{species.distribution.documented.elevation.max} m</>} <span className="eco-small">({species.distribution.documented.source.title})</span></>
              : species.distribution.literature?.items?.length
                ? <ul className="eco-plain eco-small">{species.distribution.literature.items.slice(0, 8).map(item => <li key={`${item.locality}|${item.source}`}>{item.locality}{item.establishmentMeans && ` (${t(ESTABLISHMENT[item.establishmentMeans] ?? item.establishmentMeans)})`} — <span className="eco-muted">{item.source ?? 'GBIF'}</span></li>)}</ul>
                : <span className="eco-muted">{status === 'loading' ? t('Cargando…') : t('No disponible en las fuentes integradas')}</span>}</dd>
            {species.distribution.documented && species.distribution.literature?.items?.length > 0 && <><dt>{t('Otras fuentes')}</dt><dd><ul className="eco-plain eco-small">{species.distribution.literature.items.slice(0, 6).map(item => <li key={`${item.locality}|${item.source}`}>{item.locality} — <span className="eco-muted">{item.source ?? 'GBIF'}</span></li>)}</ul></dd></>}
            <dt>{t('Distribución potencial')}</dt><dd><span className="eco-muted">{t('No integrada (requiere modelos de distribución publicados, como BioModelos; fase posterior).')}</span></dd>
          </dl>
        </section>

        <section className="eco-sheet">
          <h3>{t('Hábitat documentado')}</h3>
          {species.habitats?.items?.length ? (
            <>
              <ul className="eco-plain eco-small">
                {species.habitats.items.slice(0, 8).map(item => <li key={`${item.habitat}|${item.media.join()}|${item.source}`}>{[item.habitat, ...item.media.map(m => t(MEDIUM[m]))].filter(Boolean).join(' · ')} — <span className="eco-muted">{item.source ?? 'GBIF'}</span></li>)}
              </ul>
              <p className="fine-print">{t('Descrito por listas de especies publicadas en GBIF; no confirma el hábitat de la especie en esta zona.')}</p>
            </>
          ) : <p className="eco-muted">{status === 'loading' ? t('Cargando…') : t('No disponible en las fuentes integradas')}</p>}
        </section>

        <section className="eco-sheet">
          <h3>{t('Ecosistema')}</h3>
          {species.ecosystems.length ? species.ecosystems.map(link => {
            const eco = ecosystemById(link.id);
            return (
              <p key={link.id}><b>{t(eco.name)}</b> — {link.basis === 'documented' ? t('asociación documentada') : t('registrada en una zona de este ecosistema (coexistencia, no dependencia demostrada)')}. <span className="fine-print">{eco.sources.map(s => ECOSYSTEM_SOURCES[s].citation).join(' ')}</span></p>
            );
          }) : <p className="eco-muted">{t('Sin ecosistema documentado para esta zona.')}</p>}
        </section>

        <section className="eco-sheet">
          <h3>{t('Información ecológica')}</h3>
          {species.ecology ? (
            <dl className="eco-dl">
              {species.ecology.lifeForm && <><dt>{t('Forma de vida')}</dt><dd>{species.ecology.lifeForm}</dd></>}
              {species.ecology.native !== null && <><dt>{t('Origen en Colombia')}</dt><dd>{species.ecology.native ? t('Nativa') : t('No nativa')}</dd></>}
              {species.ecology.elevation && <><dt>{t('Rango altitudinal')}</dt><dd>{species.ecology.elevation.min}–{species.ecology.elevation.max} m</dd></>}
              {species.ecology.biogeography && <><dt>{t('Región biogeográfica')}</dt><dd>{species.ecology.biogeography}</dd></>}
              {species.ecology.globalRange && <><dt>{t('Distribución global')}</dt><dd>{species.ecology.globalRange}</dd></>}
              <dt>{t('Fuente')}</dt><dd className="eco-small">{species.ecology.source.citation}</dd>
            </dl>
          ) : <p className="eco-muted">{t('No disponible en las fuentes integradas en esta fase.')}</p>}
        </section>

        <section className="eco-sheet">
          <h3>{t('Información térmica documentada')}</h3>
          <ThermalInfo entry={limit ?? null} habitat={impact?.baseline?.absolute ?? null} envelope={impact?.envelope ?? null} />
          {!limit && !impact && <p className="eco-muted eco-small">{t('El laboratorio ecológico puede estimar las temperaturas de los lugares donde se ha registrado a partir de los registros.')}</p>}
        </section>

        <section className="eco-sheet">
          <h3>{t('Fuentes y licencias')}</h3>
          <ul className="eco-plain eco-small">
            <li>{t('Taxonomía y registros: GBIF.org; cada registro conserva la licencia de su conjunto de datos (CC0, CC BY o CC BY-NC).')}</li>
            {species.photo && <li>{t('Fotografía: {source}, licencia {license}.', { source: species.photo.source, license: species.photo.license })}</li>}
            {limit?.sources?.includes('globtherm') && <li>{t('Límites térmicos medidos: GlobTherm (Bennett et al. 2018), CC0.')}</li>}
            {limit?.sources?.includes('tpc') && <li>{t('Curvas de rendimiento térmico: Buckley, Huey y Kingsolver (2022), CC0.')}</li>}
            {species.conservation.some(c => c.scope === 'national') && <li>{t('Categoría nacional: Resolución 0126 de 2024 (MinAmbiente), publicada por SiB Colombia, CC0.')}</li>}
            {species.conservation.some(c => c.scope === 'global') && <li>{t('Categoría global: Lista Roja de Especies Amenazadas de la UICN, consultada a través de GBIF; uso no comercial con cita.')}</li>}
            {species.sources.includes('inaturalist') && <li>{t('Nombres comunes o foto complementarios: iNaturalist.')}</li>}
            {species.sources.includes('co-plant-catalogue') && <li>{species.ecology?.source.citation}</li>}
            {species.distribution.literature?.items?.length > 0 && <li>{t('Distribución documentada y hábitat: listas de especies publicadas en GBIF (cada entrada indica su fuente).')}</li>}
            {species.description && <li>{t('Descripción: Wikipedia, CC BY-SA, a través de iNaturalist.')}</li>}
            {species.stale && <li>{t('Algunos datos se muestran desde la copia guardada en este navegador porque la fuente no respondió.')}</li>}
          </ul>
        </section>
      </div>
    </dialog>
  );
}

export { CATEGORY_LABELS };
