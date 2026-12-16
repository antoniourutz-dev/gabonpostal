import { useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, FolderOpen, Globe2, Heart, Moon, Plus,
  Search, Smile, Sun, X, SlidersHorizontal, Sparkles, Scissors,
} from 'lucide-react';
import type { Language, StudioTheme, StoredProjectMeta } from '../types/document';
import { TEMPLATE_CATEGORIES, TEMPLATES_CATALOG, type TemplateDefinition, type TemplateCategory } from '../templates/templatesCatalog';
import { TemplateThumb } from './TemplateThumb';
import './welcome.css';

interface WelcomeScreenProps {
  lang: Language;
  theme: StudioTheme;
  onChangeLang: (l: Language) => void;
  onChangeTheme: (th: StudioTheme) => void;
  savedProjects: StoredProjectMeta[];
  onCreateBlank: () => void;
  onStartFreeDraw: () => void;
  onStartWorkshop: (w: 'tree' | 'snowman' | 'snowglobe' | 'surprise' | 'crafts') => void;
  onStartPhotoCard: () => void;
  onOpenProjects: () => void;
  onSelectTemplate: (tpl: TemplateDefinition, kids?: boolean) => void;
}

const labels = {
  es: {
    home: 'Inicio', templates: 'Plantillas', workshops: 'Talleres', favorites: 'Favoritas', projects: 'Mis proyectos',
    headline: 'Crea tu postal de', holiday: 'Navidad', intro: 'Diseña, anima y comparte tus mejores deseos.',
    create: 'Crear desde cero', kids: 'Modo peques', gallery: 'Plantillas navideñas',
    tools: ['Con tu foto', 'Dibujo libre', 'Decora el árbol', 'Bola de nieve', 'Regalo sorpresa', 'Muñeco de nieve'],
    search: 'Buscar plantillas', all: 'Todas', more: 'Más estilos', favorite: 'Favorita', noResults: 'No hay plantillas para esta búsqueda.',
    empty: 'Pulsa el corazón de una plantilla para guardarla aquí.', reset: 'Ver todas las plantillas', theme: 'Cambiar tema',
    language: 'Idioma', clear: 'Borrar búsqueda', easy: 'Elige una postal para pintar y añadir pegatinas.',
    filters: ['Elegantes', 'Infantiles', 'Navidad vasca', 'Con foto', 'Belén y Reyes', 'Acuarela', 'Nórdicas'],
  },
  eu: {
    home: 'Hasiera', templates: 'Txantiloiak', workshops: 'Tailerrak', favorites: 'Gogokoak', projects: 'Nire proiektuak',
    headline: 'Sortu zure', holiday: 'Gabon-postala', intro: 'Diseinatu, animatu eta partekatu zure desiorik onenak.',
    create: 'Hutsetik hasi', kids: 'Haurrentzat', gallery: 'Gabonetako txantiloiak',
    tools: ['Argazkiarekin', 'Marraztu libreki', 'Apaindu zuhaitza', 'Elur-bola', 'Opari sorpresa', 'Elur-panpina'],
    search: 'Bilatu txantiloiak', all: 'Guztiak', more: 'Estilo gehiago', favorite: 'Gogokoa', noResults: 'Ez dago emaitzarik.',
    empty: 'Sakatu bihotza txantiloia hemen gordetzeko.', reset: 'Ikusi txantiloi guztiak', theme: 'Aldatu gaia',
    language: 'Hizkuntza', clear: 'Garbitu bilaketa', easy: 'Aukeratu postal bat margotzeko eta eranskailuak jartzeko.',
    filters: ['Dotoreak', 'Haurrentzat', 'Euskal Gabonak', 'Argazkiarekin', 'Jaiotza eta Erregeak', 'Akuarela', 'Nordikoak'],
  },
  en: {
    home: 'Home', templates: 'Templates', workshops: 'Workshops', favorites: 'Favorites', projects: 'My projects',
    headline: 'Create your', holiday: 'Christmas card', intro: 'Design, animate and share your warmest wishes.',
    create: 'Start from scratch', kids: 'Kids mode', gallery: 'Christmas templates',
    tools: ['Photo card', 'Free drawing', 'Decorate a tree', 'Snow globe', 'Surprise gift', 'Snowman'],
    search: 'Search templates', all: 'All', more: 'More styles', favorite: 'Favorite', noResults: 'No matching templates.',
    empty: 'Tap the heart on a template to save it here.', reset: 'View all templates', theme: 'Switch theme',
    language: 'Language', clear: 'Clear search', easy: 'Pick a card to paint and decorate with stickers.',
    filters: ['Elegant', 'Playful', 'Basque Christmas', 'Photo', 'Nativity & Kings', 'Watercolor', 'Nordic'],
  },
};

const mainCategories: TemplateCategory[] = ['elegante', 'divertida', 'vasca', 'fotografica', 'belen', 'acuarela', 'nordica'];
const moreCategories = TEMPLATE_CATEGORIES.filter(c => !mainCategories.includes(c.id));
const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
type Page = 'home' | 'templates' | 'workshops' | 'favorites' | 'kids';

export function WelcomeScreen({
  lang, theme, onChangeLang, onChangeTheme, savedProjects, onCreateBlank, onStartFreeDraw,
  onStartWorkshop, onStartPhotoCard, onOpenProjects, onSelectTemplate,
}: WelcomeScreenProps) {
  const t = labels[lang];
  const [page, setPage] = useState<Page>('home');
  const [category, setCategory] = useState<TemplateCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem('gabon_templates') || '[]');
      if (Array.isArray(ids)) return ids;
    } catch { /* Local storage may be unavailable. */ }
    return [];
  });

  function navigate(next: Page) {
    setPage(next);
    setQuery('');
    setCategory('all');
    window.scrollTo(0, 0);
  }

  function toggleFavorite(id: string) {
    const ids = favorites.includes(id) ? favorites.filter(f => f !== id) : [...favorites, id];
    setFavorites(ids);
    try { localStorage.setItem('gabon_templates', JSON.stringify(ids)); } catch { /* Keep in memory. */ }
  }

  const kids = page === 'kids';
  const workshop = page === 'workshops';
  const actions = [onStartPhotoCard, onStartFreeDraw, () => onStartWorkshop('tree'),
    () => onStartWorkshop('snowglobe'), () => onStartWorkshop('surprise'), () => onStartWorkshop('snowman')];
  const keywords = normalize(query.trim()).split(/\s+/);
  const matches = TEMPLATES_CATALOG.filter(tpl => {
    if (kids && tpl.category === 'fotografica') return false;
    if (page === 'favorites' && !favorites.includes(tpl.id)) return false;
    if (category !== 'all' && tpl.category !== category) return false;
    const cat = TEMPLATE_CATEGORIES.find(c => c.id === tpl.category)!;
    const haystack = normalize([tpl.name, tpl.nameEu, tpl.nameEn, tpl.categoryLabel, cat[lang],
      t.filters[mainCategories.indexOf(tpl.category)], tpl.id.replaceAll('_', ' ')].join(' '));
    return keywords.every(k => haystack.includes(k));
  });
  if (kids) matches.sort((a, b) => Number(b.category === 'divertida') - Number(a.category === 'divertida'));
  const other = moreCategories.find(c => c.id === category);
  return (
    <div className="welcome" lang={lang}>
      <header className="home-header">
        <div className="home-shell home-head">
          <button className="home-logo" onClick={() => navigate('home')}>
            <img src="/mark.svg" alt="" width="43" height="42" />Gabon Studio
          </button>
          <nav aria-label="Gabon Studio">
            {(['home', 'templates', 'workshops', 'favorites'] as const).map(item =>
              <button key={item} aria-current={page === item ? 'page' : undefined} onClick={() => navigate(item)}>
                {item === 'favorites' && <Heart size={16} />}{t[item]}
              </button>)}
          </nav>
          <div className="home-options">
            <label className="home-select language">
              <Globe2 size={17} />{lang.toUpperCase()}<ChevronDown size={14} />
              <select aria-label={t.language} value={lang} onChange={e => onChangeLang(e.target.value as Language)}>
                <option value="es">Español</option><option value="eu">Euskara</option><option value="en">English</option>
              </select>
            </label>
            <button aria-label={t.theme} title={t.theme} onClick={() => onChangeTheme(theme === 'magic' ? 'elegant' : 'magic')}>
              {theme === 'magic' ? <Moon size={19} /> : <Sun size={19} />}
            </button>
            <button className="home-projects" onClick={onOpenProjects} aria-label={t.projects} title={t.projects}>
              <FolderOpen size={19} /><span>{t.projects}</span>
              {!!savedProjects.length && <b>{savedProjects.length}</b>}
            </button>
          </div>
        </div>
      </header>

      <main className="home-shell">
        {page === 'home' && (
          <section className="winter-banner">
            <h1>{t.headline}<br /><em>{t.holiday}</em></h1>
            <p>{t.intro}</p>
            <div className="banner-actions">
              <button onClick={onCreateBlank}><Plus size={21} strokeWidth={2.5} />{t.create}</button>
              <button onClick={() => navigate('kids')}><Smile size={20} />{t.kids}</button>
            </div>
          </section>
        )}

        {workshop && <h1 className="home-title">{t.workshops}</h1>}
        {(page === 'home' || workshop) && (
          <section className={workshop ? 'activity-list expanded' : 'activity-list'} aria-label={t.workshops}>
            {actions.map((action, i) => <button key={i} onClick={action}>
              <span className="activity-art" style={{ backgroundPosition: `${(i % 3) * 50}% ${i < 3 ? 0 : 100}%` }} />
              {t.tools[i]}<ChevronRight size={16} />
            </button>)}
            {workshop && <>
              <button onClick={() => onStartWorkshop('crafts')}><Scissors />{TEMPLATE_CATEGORIES.find(c => c.id === 'manualidades')![lang]}<ChevronRight /></button>
              <button onClick={() => navigate('kids')}><Smile />{t.kids}<ChevronRight /></button>
              <button onClick={onCreateBlank}><Plus />{t.create}<ChevronRight /></button>
            </>}
          </section>
        )}

        <section className="home-gallery">
          <div className="gallery-heading">
            <h2 className="home-title">{page === 'favorites' ? t.favorites : kids ? t.kids : t.gallery}</h2>
            <label className="home-search">
              <Search size={18} />
              <input ref={search} placeholder={t.search} aria-label={t.search} value={query} onChange={e => setQuery(e.target.value)} />
              {query && <button aria-label={t.clear} onClick={() => { setQuery(''); search.current?.focus(); }}><X size={16} /></button>}
            </label>
          </div>
          {kids && <p className="kids-help"><Sparkles size={18} />{t.easy}</p>}
          <div className="home-filters">
            <button onClick={() => setCategory('all')} aria-pressed={category === 'all'}>{t.all}</button>
            {mainCategories.map((cat, i) => !(kids && cat === 'fotografica') &&
              <button key={cat} onClick={() => setCategory(cat)} aria-pressed={category === cat}>{t.filters[i]}</button>)}
            <label className="home-select" data-selected={!!other}>
              <SlidersHorizontal size={15} />{other?.[lang] || t.more}<ChevronDown size={15} />
              <select value={other?.id || ''} aria-label={t.more} onChange={e => setCategory(e.target.value as TemplateCategory || 'all')}>
                <option value="">{t.all}</option>
                {moreCategories.map(c => <option key={c.id} value={c.id}>{c[lang]}</option>)}
              </select>
            </label>
          </div>
          <div className="card-library">
            {matches.map(tpl => {
              const name = lang === 'eu' ? tpl.nameEu : lang === 'en' ? tpl.nameEn : tpl.name;
              const favorite = favorites.includes(tpl.id);
              return <article key={tpl.id}>
                <button className="choose-card" onClick={() => onSelectTemplate(tpl, kids)}>
                  <span className="card-print" style={{ backgroundColor: tpl.previewBg }}>
                    <TemplateThumb template={tpl} lang={lang} width={640} height={480} />
                  </span>
                  <span className="card-name">{name}</span>
                </button>
                <button className="save-heart" onClick={() => toggleFavorite(tpl.id)} aria-pressed={favorite} aria-label={`${t.favorite} · ${name}`}>
                  <Heart size={17} fill={favorite ? 'currentColor' : 'none'} />
                </button>
              </article>;
            })}
          </div>
          {!matches.length && <div className="gallery-empty" role="status">
            {page === 'favorites' && !favorites.length ? t.empty : t.noResults}
            <button onClick={() => navigate(kids ? 'kids' : 'templates')}>{t.reset}</button>
          </div>}
        </section>
      </main>
    </div>
  );
}
