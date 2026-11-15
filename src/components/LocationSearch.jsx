import React, { useEffect, useId, useRef, useState } from 'react';
import { LoaderCircle, MapPin, Search, X } from 'lucide-react';
import { searchLocations } from '../services/geocoding.js';
import { useI18n } from '../i18n/index.jsx';

function locationSubtitle(place) {
  return [place.admin1, place.country].filter(Boolean).join(', ');
}

/** Worldwide place search (Open-Meteo Geocoding) with keyboard navigation. */
export default function LocationSearch({ onSelect }) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapperRef = useRef(null);
  const chosenLabel = useRef('');
  const listId = useId();

  useEffect(() => {
    const cleanQuery = query.trim();
    // The text of a place just chosen is not a new search.
    if (chosenLabel.current && query === chosenLabel.current) return undefined;
    if (cleanQuery.length < 2) {
      setResults([]);
      setError('');
      setLoading(false);
      return undefined;
    }

    setResults([]);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const matches = await searchLocations(cleanQuery, controller.signal);
        setResults(matches);
        setHighlight(0);
        setOpen(true);
      } catch (err) {
        if (err.name !== 'AbortError') setError('No se pudo consultar el buscador de lugares. Revisa la conexión e inténtalo de nuevo.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    function closeOnOutsideClick(event) {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  function choose(place) {
    const label = `${place.name}, ${place.country}`;
    chosenLabel.current = label;
    onSelect(place);
    setQuery(label);
    setOpen(false);
  }

  function clear() {
    setQuery('');
    setResults([]);
    setError('');
    setOpen(false);
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') setOpen(false);
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault();
      setOpen(true);
      setHighlight(index => (index + 1) % results.length);
    }
    if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault();
      setHighlight(index => (index - 1 + results.length) % results.length);
    }
    if (event.key === 'Enter' && results[highlight]) {
      event.preventDefault();
      choose(results[highlight]);
    }
  }

  const showPanel = open && (results.length > 0 || error || (query.trim().length >= 2 && !loading));

  return (
    <div className="search" ref={wrapperRef}>
      <div className="search-box">
        <Search size={17} className="search-icon" aria-hidden="true" />
        <input
          role="combobox"
          aria-expanded={Boolean(showPanel)}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showPanel && results[highlight] ? `${listId}-${highlight}` : undefined}
          autoComplete="off"
          value={query}
          onChange={event => { chosenLabel.current = ''; setQuery(event.target.value); setOpen(true); }}
          onFocus={() => results.length && !chosenLabel.current && setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t('Buscar ciudad, región o país')}
          aria-label={t('Buscar ubicación')}
        />
        {loading && <LoaderCircle className="spin" size={17} aria-label={t('Buscando')} />}
        {!loading && query && <button type="button" className="icon-button" onClick={clear} aria-label={t('Limpiar búsqueda')}><X size={16} /></button>}
      </div>

      {showPanel && (
        <div className="search-results" id={listId} role="listbox" aria-label={t('Resultados de ubicación')}>
          {error && <div className="search-message is-error">{t(error)}</div>}
          {!error && results.map((place, index) => (
            <button
              type="button"
              role="option"
              id={`${listId}-${index}`}
              aria-selected={index === highlight}
              className="search-row"
              key={`${place.id}-${place.latitude}-${place.longitude}`}
              onMouseEnter={() => setHighlight(index)}
              onClick={() => choose(place)}
            >
              <MapPin size={16} aria-hidden="true" />
              <span className="search-row-copy">
                <strong>{place.name}</strong>
                <small>{locationSubtitle(place)}</small>
              </span>
              <span className="search-row-coords">{place.latitude.toFixed(2)}°, {place.longitude.toFixed(2)}°</span>
            </button>
          ))}
          {!error && results.length === 0 && <div className="search-message">{t('Sin coincidencias. Prueba con otro nombre o escribe coordenadas en el panel lateral.')}</div>}
          <div className="search-attribution">{t('Nombres y coordenadas: GeoNames, vía Open-Meteo Geocoding')}</div>
        </div>
      )}
    </div>
  );
}
