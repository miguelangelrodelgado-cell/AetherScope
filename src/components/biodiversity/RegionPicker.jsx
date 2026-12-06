import React, { useEffect, useState } from 'react';
import { Globe2, MapPin } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { COUNTRIES, COVERAGE_STATUS, PRESET_REGIONS, regionFromGadm, countryById } from '../../coverage/coverage.js';
import { gadmSubregions } from '../../biodiversity/sources/gbif.js';

/**
 * Geographic coverage + region selection, shared by «Biodiversidad» and the
 * ecological lab. Countries that are not available are shown as «Próximamente»
 * and cannot be selected (no query, no result).
 * `levels` limits the selectable administrative levels (the lab needs a
 * municipality or a radius, because one climate value for a whole department
 * would mix very different climates).
 */
export default function RegionPicker({ region, onChange, levels = [1, 2], idPrefix = 'region' }) {
  const { t } = useI18n();
  const country = countryById(region.country);
  const [departments, setDepartments] = useState(null);
  const [municipalities, setMunicipalities] = useState(null);
  const [department, setDepartment] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    gadmSubregions(country.gadm, 1, { signal: controller.signal })
      .then(setDepartments)
      .catch(e => { if (e.name !== 'AbortError') setError(t('No se pudo cargar la lista de departamentos. Puedes usar las zonas iniciales.')); });
    return () => controller.abort();
  }, [country.gadm]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!department) { setMunicipalities(null); return undefined; }
    const controller = new AbortController();
    gadmSubregions(department, 2, { signal: controller.signal })
      .then(setMunicipalities)
      .catch(e => { if (e.name !== 'AbortError') setError(t('No se pudo cargar la lista de municipios.')); });
    return () => controller.abort();
  }, [department]); // eslint-disable-line react-hooks/exhaustive-deps

  const presets = PRESET_REGIONS.filter(r => r.kind === 'radius' || levels.includes(r.level));

  return (
    <div className="eco-region">
      <div className="eco-coverage" role="group" aria-label={t('Cobertura geográfica')}>
        <span className="field-label"><Globe2 size={14} aria-hidden="true" /> {t('Cobertura geográfica')}</span>
        <ul className="eco-countries">
          {COUNTRIES.map(c => (
            <li key={c.id} className={c.status === COVERAGE_STATUS.available ? 'is-available' : 'is-soon'} aria-current={c.id === region.country ? 'true' : undefined}>
              <span className="eco-country-name">{t(c.name)}</span>
              <span className="eco-country-status">{c.status === COVERAGE_STATUS.available ? t('Disponible') : t('Próximamente')}</span>
            </li>
          ))}
        </ul>
        <p className="fine-print">{t('Esta fase cubre solo Colombia. Los demás países se integrarán en etapas posteriores; hasta entonces no se consultan ni se muestran resultados para ellos.')}</p>
      </div>

      <div className="eco-region-row">
        <label className="field" htmlFor={`${idPrefix}-preset`}>
          <span className="field-label"><MapPin size={14} aria-hidden="true" /> {t('Zona')}</span>
          <select
            id={`${idPrefix}-preset`}
            className="text-input"
            value={presets.some(p => p.id === region.id) ? region.id : ''}
            onChange={event => { const next = presets.find(p => p.id === event.target.value); if (next) onChange(next); }}
          >
            {!presets.some(p => p.id === region.id) && <option value="">{region.name}</option>}
            {presets.map(p => <option key={p.id} value={p.id}>{t(p.name)}</option>)}
          </select>
        </label>
        <label className="field" htmlFor={`${idPrefix}-department`}>
          <span className="field-label">{t('Departamento')}</span>
          <select
            id={`${idPrefix}-department`}
            className="text-input"
            value={department}
            disabled={!departments}
            onChange={event => {
              const gid = event.target.value;
              setDepartment(gid);
              const item = departments?.find(d => d.id === gid);
              if (item && levels.includes(1)) onChange(regionFromGadm(item, region.country));
            }}
          >
            <option value="">{departments ? t('Elegir…') : t('Cargando…')}</option>
            {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="field" htmlFor={`${idPrefix}-municipality`}>
          <span className="field-label">{t('Municipio')}</span>
          <select
            id={`${idPrefix}-municipality`}
            className="text-input"
            value={region.level === 2 && region.gadmGid?.startsWith(department.replace(/_\d$/, '')) ? region.gadmGid : ''}
            disabled={!municipalities}
            onChange={event => { const item = municipalities?.find(m => m.id === event.target.value); if (item) onChange(regionFromGadm(item, region.country)); }}
          >
            <option value="">{department ? (municipalities ? t('Elegir…') : t('Cargando…')) : t('Primero el departamento')}</option>
            {municipalities?.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="fine-print">{error}</p>}
    </div>
  );
}
