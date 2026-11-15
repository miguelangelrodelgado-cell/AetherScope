import React, { useMemo, useState } from 'react';
import { ExternalLink, Newspaper, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import useNews from '../news/useNews.js';
import { NEWS_CATEGORIES, OTHER_CATEGORY } from '../news/classify.js';
import StatusMessage from '../components/ui/StatusMessage.jsx';

const KIND_LABELS = {
  institutional: 'Fuente institucional',
  journalism: 'Periodismo',
  research: 'Divulgación de investigaciones'
};
const CATEGORY_LABEL = Object.fromEntries([...NEWS_CATEGORIES, OTHER_CATEGORY].map(category => [category.id, category.label]));
const PAGE = 8;

function useFormatters(intl) {
  return useMemo(() => {
    const date = new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'short', year: 'numeric' });
    const dateTime = new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const relative = new Intl.RelativeTimeFormat(intl, { numeric: 'auto' });
    const ago = iso => {
      const minutes = Math.round((Date.parse(iso) - Date.now()) / 60000);
      if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute');
      const hours = Math.round(minutes / 60);
      if (Math.abs(hours) < 24) return relative.format(hours, 'hour');
      return relative.format(Math.round(hours / 24), 'day');
    };
    return { date: iso => date.format(new Date(iso)), dateTime: value => dateTime.format(new Date(value)), ago };
  }, [intl]);
}

function NewsImage({ item, featured }) {
  const [failed, setFailed] = useState(false);
  if (!item.image || failed) return null;
  return (
    <img
      className={featured ? 'news-image news-image-featured' : 'news-image'}
      src={item.image}
      alt=""
      loading={featured ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      width={featured ? 640 : 160}
      height={featured ? 360 : 100}
      onError={() => setFailed(true)}
    />
  );
}

function NewsItem({ item, source, featured, showImages, fmt }) {
  const { t, locale } = useI18n();
  const places = item.places?.names?.map(name => name[locale] ?? name.es).join(', ');
  const otherLanguage = item.lang !== locale;
  return (
    <article className={featured ? 'news-item news-featured' : 'news-item'}>
      {showImages && <NewsImage item={item} featured={featured} />}
      <div className="news-body">
        <p className="news-meta">
          <span className={`news-kind news-kind-${item.kind}`}>{t(KIND_LABELS[item.kind] ?? 'Periodismo')}</span>
          <span className="news-source">{source?.name ?? item.sourceId}</span>
          <time dateTime={item.publishedAt} title={fmt.dateTime(item.publishedAt)}>{fmt.date(item.publishedAt)} · {fmt.ago(item.publishedAt)}</time>
        </p>
        <h3 className="news-title" lang={item.lang}>
          <a href={item.link} target="_blank" rel="noopener noreferrer">{item.title}</a>
        </h3>
        {item.summary && <p className="news-summary" lang={item.lang}>{item.summary}</p>}
        <p className="news-tags">
          <span className="news-category" title={t('Tema asignado automáticamente por palabras del titular y el resumen. No indica causas.')}>{t(CATEGORY_LABEL[item.category] ?? OTHER_CATEGORY.label)}</span>
          {places && <span className="news-place">{item.places.basis === 'source' ? t('Lugar indicado por la fuente: {places}', { places }) : t('Menciona: {places}', { places })}</span>}
          {otherLanguage && <span className="news-lang">{item.lang === 'es' ? t('Titular y resumen originales en español') : t('Titular y resumen originales en inglés')}</span>}
        </p>
        <a className="news-read" href={item.link} target="_blank" rel="noopener noreferrer">
          {t('Leer en {source}', { source: source?.name ?? item.sourceId })} <ExternalLink size={13} aria-hidden="true" />
          <span className="visually-hidden"> {t('(se abre en una pestaña nueva)')}</span>
        </a>
      </div>
    </article>
  );
}

/**
 * «Noticias ambientales»: recent articles from institutional and journalistic
 * sources, with links to the originals. Separate from AetherScope's data and
 * model projections; nothing here is generated or translated.
 */
export default function NewsSection({ quality = 'high' }) {
  const { t, locale, intl } = useI18n();
  const news = useNews();
  const fmt = useFormatters(intl);
  const [category, setCategory] = useState('all');
  const [language, setLanguage] = useState('all');
  const [visible, setVisible] = useState(PAGE);
  const saveData = typeof navigator !== 'undefined' && navigator.connection?.saveData;
  const [imagesOn, setImagesOn] = useState(() => quality !== 'light' && !saveData);

  const sources = useMemo(() => Object.fromEntries((news.data?.sources ?? []).map(source => [source.id, source])), [news.data]);
  const items = news.data?.items ?? [];
  const counts = useMemo(() => {
    const result = {};
    for (const item of items) if (language === 'all' || item.lang === language) result[item.category] = (result[item.category] ?? 0) + 1;
    return result;
  }, [items, language]);
  const filtered = useMemo(() => items.filter(item => (category === 'all' || item.category === category) && (language === 'all' || item.lang === language)), [items, category, language]);
  const featured = filtered.find(item => item.image && imagesOn) ?? filtered[0] ?? null;
  const rest = filtered.filter(item => item !== featured);
  const okSources = (news.data?.sources ?? []).filter(source => source.status === 'ok');
  const failedSources = (news.data?.sources ?? []).filter(source => source.status !== 'ok');
  const categories = [...NEWS_CATEGORIES, OTHER_CATEGORY].filter(item => counts[item.id]);

  const choose = setter => value => { setter(value); setVisible(PAGE); };

  return (
    <div className="news-page">
      <header className="news-head">
        <div className="news-heading">
          <Newspaper size={22} aria-hidden="true" className="panel-icon" />
          <div>
            <h2>{t('Noticias ambientales')}</h2>
            <p className="news-lede">{t('Acontecimientos recientes sobre clima y medio ambiente, de fuentes institucionales y periodísticas. Cada noticia enlaza al artículo original.')}</p>
          </div>
        </div>
        <div className="news-actions">
          <button type="button" className="secondary-button news-refresh" onClick={news.refresh} disabled={news.refreshing} aria-busy={news.refreshing}>
            <RefreshCw size={14} aria-hidden="true" className={news.refreshing ? 'is-spinning' : ''} />
            {news.refreshing ? t('Actualizando…') : t('Actualizar')}
          </button>
          <p className="news-updated" aria-live="polite">
            {news.data
              ? <>{news.from === 'cache' ? t('Guardadas en este navegador el {date}', { date: fmt.dateTime(news.savedAt) }) : t('Actualizado el {date}', { date: fmt.dateTime(news.data.generatedAt) })}{' · '}{t('{ok} de {total} fuentes respondieron', { ok: okSources.length, total: news.data.sources.length })}</>
              : news.status === 'loading' ? t('Cargando noticias…') : null}
          </p>
        </div>
      </header>

      <p className="news-note" role="note">
        {t('Estas noticias no son datos de AetherScope ni resultados de los modelos climáticos. El tema de cada noticia se asigna automáticamente por palabras clave y no significa que un fenómeno haya sido causado por el cambio climático: esa relación solo la establece, cuando corresponde, el artículo original.')}
      </p>

      {news.error === 'offline' && news.data && <StatusMessage>{t('Sin conexión: se muestran las noticias guardadas en este navegador.')}</StatusMessage>}
      {news.error && news.error !== 'offline' && news.data && <StatusMessage>{t('No se pudieron actualizar las noticias; se muestran las guardadas en este navegador.')}</StatusMessage>}

      {!news.data && news.status === 'loading' && <p className="news-empty">{t('Cargando noticias…')}</p>}
      {!news.data && news.status === 'error' && (
        <StatusMessage kind="error" action={<button type="button" className="text-button" onClick={news.refresh}>{t('Reintentar')}</button>}>
          {news.error === 'offline'
            ? t('Sin conexión y sin noticias guardadas en este navegador. Vuelve a intentarlo cuando haya conexión.')
            : news.error === 'sources'
              ? t('Ninguna fuente de noticias respondió en este momento. No se muestra contenido de ejemplo.')
              : t('No se pudo contactar con el servicio de noticias. No se muestra contenido de ejemplo.')}
        </StatusMessage>
      )}
      {!news.data && news.status === 'empty' && <p className="news-empty">{t('Las fuentes respondieron, pero no hay noticias de los últimos {days} días.', { days: 45 })}</p>}

      {news.data && (
        <>
          <div className="news-filters">
            <div className="news-chips" role="radiogroup" aria-label={t('Filtrar por tema')}>
              <button type="button" role="radio" aria-checked={category === 'all'} onClick={() => choose(setCategory)('all')}>{t('Todos los temas')}</button>
              {categories.map(item => (
                <button key={item.id} type="button" role="radio" aria-checked={category === item.id} onClick={() => choose(setCategory)(item.id)}>
                  {t(item.label)} <span className="news-count">{counts[item.id]}</span>
                </button>
              ))}
            </div>
            <div className="news-filter-row">
              <div className="segmented segmented-quiet" role="radiogroup" aria-label={t('Idioma de las noticias')}>
                {[['all', 'Todos los idiomas'], ['es', 'En español'], ['en', 'En inglés']].map(([value, label]) => (
                  <button key={value} type="button" role="radio" aria-checked={language === value} onClick={() => choose(setLanguage)(value)}>{t(label)}</button>
                ))}
              </div>
              <label className="news-toggle">
                <input type="checkbox" checked={imagesOn} onChange={event => setImagesOn(event.target.checked)} />
                {t('Mostrar imágenes')}
              </label>
            </div>
          </div>

          {!featured && <p className="news-empty">{t('No hay noticias con este filtro.')}</p>}
          {featured && (
            <section aria-label={t('Noticia destacada')}>
              <NewsItem item={featured} source={sources[featured.sourceId]} featured showImages={imagesOn} fmt={fmt} />
            </section>
          )}
          {rest.length > 0 && (
            <section className="news-list" aria-label={t('Noticias recientes')}>
              <h3 className="news-list-title">{t('Noticias recientes')}</h3>
              {rest.slice(0, visible).map(item => <NewsItem key={item.id} item={item} source={sources[item.sourceId]} showImages={imagesOn} fmt={fmt} />)}
              {rest.length > visible && (
                <button type="button" className="secondary-button news-more" onClick={() => setVisible(value => value + PAGE)}>
                  {t('Mostrar más noticias ({n} restantes)', { n: rest.length - visible })}
                </button>
              )}
            </section>
          )}

          <details className="news-sources">
            <summary>{t('Fuentes consultadas')}</summary>
            <ul>
              {news.data.sources.map(source => (
                <li key={source.id}>
                  <a href={source.homepage} target="_blank" rel="noopener noreferrer">{source.name}</a>
                  {' · '}{t(KIND_LABELS[source.kind])}{' · '}{source.lang === 'es' ? t('español') : t('inglés')}
                  {' · '}{source.status === 'ok' ? t('{n} noticias recientes', { n: source.count }) : <span className="news-source-error">{t('no respondió')}</span>}
                </li>
              ))}
            </ul>
            <p className="fine-print">
              {t('Se muestran noticias de los últimos {days} días con fecha de publicación válida; las que no tienen fecha no se muestran. Los titulares y resúmenes se muestran tal como los publica cada fuente, sin traducción automática. Imágenes y textos pertenecen a sus autores.', { days: news.data.maxAgeDays ?? 45 })}
              {failedSources.length > 0 && ` ${t('Sin respuesta en la última consulta: {names}.', { names: failedSources.map(source => source.name).join(', ') })}`}
            </p>
          </details>
        </>
      )}
    </div>
  );
}
