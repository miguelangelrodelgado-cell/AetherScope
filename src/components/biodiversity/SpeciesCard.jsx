import React, { useState } from 'react';
import { Leaf, PawPrint, Thermometer } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { GROUPS, commonName } from '../../biodiversity/model.js';
import { attributionParts } from '../../biodiversity/licenses.js';

export const CATEGORY_LABELS = {
  EX: 'Extinta', EW: 'Extinta en estado silvestre', CR: 'En peligro crítico', EN: 'En peligro', VU: 'Vulnerable',
  NT: 'Casi amenazada', LC: 'Preocupación menor', DD: 'Datos insuficientes', NE: 'No evaluada'
};

export function CategoryBadge({ entry, compact = false }) {
  const { t } = useI18n();
  const scope = entry.scope === 'national' ? t('Nacional') : t('Global (UICN)');
  return (
    <span className={`eco-cat eco-cat-${entry.category}`} title={`${scope}: ${t(CATEGORY_LABELS[entry.category] ?? entry.category)} — ${entry.authority}`}>
      <span className="eco-cat-scope">{scope}</span>
      <b>{entry.category}</b>
      {!compact && <span className="eco-cat-label">{t(CATEGORY_LABELS[entry.category] ?? entry.category)}</span>}
    </span>
  );
}

export function PhotoCredit({ photo }) {
  const { t } = useI18n();
  const { who, license, source, url } = attributionParts(photo);
  return (
    <span className="eco-credit">
      {who ? `© ${who}` : t('Autor no indicado')} · {license} · {url ? <a href={url} target="_blank" rel="noreferrer">{source}</a> : source}
    </span>
  );
}

export function SpeciesPhoto({ species, size = 'card', photo = species.photo, pending = false }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const Icon = GROUPS[species.group]?.kingdom === 'flora' ? Leaf : PawPrint;
  if (pending && !photo) return <div className={`eco-photo eco-photo-${size} eco-skeleton`} role="img" aria-label={t('Buscando fotografía…')} />;
  if (!photo || failed) {
    return (
      <div className={`eco-photo eco-photo-empty eco-photo-${size}`} role="img" aria-label={t('Sin fotografía con licencia abierta')}>
        <Icon size={28} aria-hidden="true" />
        <span>{t('Sin fotografía con licencia abierta')}</span>
      </div>
    );
  }
  return (
    <figure className={`eco-photo eco-photo-${size}`}>
      <img src={size === 'card' ? photo.thumbUrl : photo.url} alt={species.canonicalName} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      <figcaption><PhotoCredit photo={photo} /></figcaption>
    </figure>
  );
}

/** One species card; `loading` renders a placeholder of the same size. */
export default function SpeciesCard({ species, count, onOpen, loading = false, error = null, photo, photoPending = false }) {
  const { t, locale, intl } = useI18n();
  if (loading || !species) {
    return (
      <li className={`eco-card is-loading${error ? ' has-error' : ''}`} aria-busy={!error}>
        <div className="eco-photo eco-photo-card eco-skeleton" />
        <div className="eco-card-body"><span className="eco-skeleton eco-skeleton-line" /><span className="eco-skeleton eco-skeleton-line short" /></div>
        {error && <p className="fine-print">{error}</p>}
      </li>
    );
  }
  const name = commonName(species, locale);
  const hasLimit = species.climateEvidence.some(e => e.kind === 'thermal-limit' && e.usable);
  return (
    <li className="eco-card">
      <SpeciesPhoto species={species} photo={photo ?? species.photo} pending={photoPending} />
      <div className="eco-card-body">
        <h3 className="eco-card-title">{name ?? <span className="eco-muted">{t('Sin nombre común registrado')}</span>}</h3>
        <p className="eco-sci"><i>{species.canonicalName}</i></p>
        <p className="eco-card-meta">
          <span>{t(GROUPS[species.group]?.label ?? 'Otros')}</span>
          <span>{t('{n} registros en la zona', { n: new Intl.NumberFormat(intl).format(count) })}</span>
        </p>
        <div className="eco-cats">
          {species.conservation.length
            ? species.conservation.map(entry => <CategoryBadge key={entry.scope} entry={entry} compact />)
            : <span className="eco-muted eco-small">{t('Sin categoría de conservación en las fuentes integradas')}</span>}
        </div>
        {hasLimit && <p className="eco-evidence-chip"><Thermometer size={13} aria-hidden="true" /> {t('Límite térmico documentado')}</p>}
        {species.stale && <p className="eco-small eco-muted">{t('Copia guardada del {date}: la fuente no respondió.', { date: new Date(species.checkedAt).toLocaleDateString(intl) })}</p>}
        <button type="button" className="secondary-button eco-card-open" onClick={() => onOpen({ ...species, photo: photo ?? species.photo })}>{t('Ver ficha')}</button>
      </div>
    </li>
  );
}
