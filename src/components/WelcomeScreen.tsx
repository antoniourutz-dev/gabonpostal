import { useState } from 'react';
import {
  Brush,
  FolderOpen,
  Gift,
  Image as ImageIcon,
  LayoutGrid,
  Plus,
  Scissors,
  Snowflake,
  Sparkles,
  Trees,
  UserRound,
  Wand2,
} from 'lucide-react';
import type { Language, StudioTheme, StoredProjectMeta } from '../types/document';
import { TRANSLATIONS } from '../i18n/translations';
import {
  CHARACTER_STYLE_GROUPS,
  getAssetById,
  getCharactersByStyle,
  type CharacterArtStyle,
} from '../assets/svgLibrary';
import { TEMPLATES_CATALOG, type TemplateDefinition } from '../templates/templatesCatalog';
import { TemplateThumb } from './TemplateThumb';
import { AssetPreviewImg } from './AssetPreviewImg';

interface WelcomeScreenProps {
  lang: Language;
  theme: StudioTheme;
  onChangeLang: (l: Language) => void;
  onChangeTheme: (th: StudioTheme) => void;
  savedProjects: StoredProjectMeta[];
  onCreateBlank: () => void;
  onOpenTemplates: () => void;
  onStartFreeDraw: () => void;
  onStartWorkshop: (w: 'tree' | 'snowman' | 'snowglobe' | 'surprise' | 'crafts') => void;
  onStartPhotoCard: () => void;
  onOpenProjects: () => void;
  onSelectTemplate: (tpl: TemplateDefinition) => void;
}

const ALL_STYLES_CURATED_IDS = [
  'char_olentzero',
  'char_nativity_holy_family',
  'char_king_melchor',
  'char_polar_bear_cartoon',
  'char_angel_watercolor',
  'char_penguin_kawaii',
] as const;

const SHORT_CHAR_LABELS: Record<string, string> = {
  char_olentzero: 'Olentzero',
  char_mari_domingi: 'Mari Domingi',
  char_santa: 'Papá Noel',
  char_reindeer: 'Reno',
  char_elf: 'Duende',
  char_snowman: 'Nieve',
  char_nativity_holy_family: 'Sagrada Familia',
  char_king_melchor: 'Melchor',
  char_king_gaspar: 'Gaspar',
  char_king_baltasar: 'Baltasar',
  char_belen_shepherd: 'Pastorcillo',
  char_belen_ox_donkey: 'Mula y Buey',
  char_belen_camel: 'Camello',
  char_polar_bear_cartoon: 'Oso Polar',
  char_santa_cartoon: 'Papá Noel',
  char_reindeer_comic: 'Reno Esquí',
  char_snowman_comic: 'Muñeco',
  char_olentzero_watercolor: 'Olentzero',
  char_angel_watercolor: 'Ángel',
  char_penguin_kawaii: 'Pingüino',
  char_gingerbread_kawaii: 'Galleta',
  char_fox_nordic: 'Zorro',
  animal_robin: 'Petirrojo',
  char_nutcracker_craft: 'Cascanueces',
  char_face_elf_frame: 'Porta-foto',
};

export function WelcomeScreen({
  lang,
  theme,
  onChangeLang,
  onChangeTheme,
  savedProjects,
  onCreateBlank,
  onOpenTemplates,
  onStartFreeDraw,
  onStartWorkshop,
  onStartPhotoCard,
  onOpenProjects,
  onSelectTemplate,
}: WelcomeScreenProps) {
  const t = TRANSLATIONS[lang];
  const featuredPreferredIds = [
    'tpl_belen_portal',
    'tpl_reyes_magos',
    'tpl_vasca_olentzero',
    'tpl_elegante_abeto',
    'tpl_divertida_snowman',
    'tpl_fantasia_aurora',
  ];
  const featured = [
    ...featuredPreferredIds
      .map((id) => TEMPLATES_CATALOG.find((tpl) => tpl.id === id))
      .filter((tpl): tpl is TemplateDefinition => Boolean(tpl)),
    ...TEMPLATES_CATALOG.filter((tpl) => tpl.featured && !featuredPreferredIds.includes(tpl.id)),
  ].slice(0, 6);
  const [styleFilter, setStyleFilter] = useState<'all' | CharacterArtStyle>('all');
  const [spotlightId, setSpotlightId] = useState<string>('char_nativity_holy_family');

  const showcaseChars =
    styleFilter === 'all'
      ? ALL_STYLES_CURATED_IDS.map((id) => getAssetById(id)).filter((a): a is NonNullable<typeof a> => Boolean(a))
      : getCharactersByStyle(styleFilter);

  const spotlightAsset =
    showcaseChars.find((c) => c.id === spotlightId) ||
    showcaseChars[0] ||
    getAssetById('char_olentzero')!;

  const spotlightStyleMeta = CHARACTER_STYLE_GROUPS.find((g) => g.id === spotlightAsset.artStyle);

  const handleSelectStyleFilter = (next: 'all' | CharacterArtStyle) => {
    setStyleFilter(next);
    const list =
      next === 'all'
        ? ALL_STYLES_CURATED_IDS.map((id) => getAssetById(id)).filter(
            (a): a is NonNullable<typeof a> => Boolean(a)
          )
        : getCharactersByStyle(next);
    if (list.length > 0 && !list.some((item) => item.id === spotlightId)) {
      setSpotlightId(list[0].id);
    }
  };

  const openTemplateForCharacter = (charId: string) => {
    const map: Record<string, string> = {
      char_nativity_holy_family: 'tpl_belen_portal',
      char_belen_shepherd: 'tpl_belen_portal',
      char_belen_ox_donkey: 'tpl_belen_portal',
      char_king_melchor: 'tpl_reyes_magos',
      char_king_gaspar: 'tpl_reyes_magos',
      char_king_baltasar: 'tpl_reyes_magos',
      char_belen_camel: 'tpl_reyes_magos',
      char_polar_bear_cartoon: 'tpl_divertida_snowman',
      char_santa_cartoon: 'tpl_divertida_duendes',
      char_reindeer_comic: 'tpl_divertida_duendes',
      char_snowman_comic: 'tpl_divertida_snowman',
      char_olentzero: 'tpl_vasca_olentzero',
      char_mari_domingi: 'tpl_vasca_olentzero',
      char_santa: 'tpl_divertida_duendes',
      char_reindeer: 'tpl_divertida_duendes',
      char_elf: 'tpl_divertida_duendes',
      char_snowman: 'tpl_divertida_snowman',
      char_olentzero_watercolor: 'tpl_acuarela_estrella',
      char_angel_watercolor: 'tpl_acuarela_abeto',
      char_penguin_kawaii: 'tpl_divertida_snowman',
      char_gingerbread_kawaii: 'tpl_manualidades_fieltro',
      char_fox_nordic: 'tpl_nordica_bosque',
      animal_robin: 'tpl_nordica_bosque',
      char_nutcracker_craft: 'tpl_manualidades_fieltro',
      char_face_elf_frame: 'tpl_foto_duende',
    };
    const found = TEMPLATES_CATALOG.find((tpl) => tpl.id === map[charId]) || TEMPLATES_CATALOG[0];
    onSelectTemplate(found);
  };

  return (
    <div
      className="min-h-screen flex flex-col paper-grain"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Clean 3-Zone Top Bar */}
      <header
        className="flex items-center justify-between gap-8 px-6 lg:px-10 py-3.5 border-b"
        style={{ backgroundColor: 'var(--bg-topbar)', borderColor: 'rgba(223,192,117,0.2)', color: 'var(--text-on-dark)' }}
      >
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#184D3A" />
            <path d="M16 4L18.5 13.5L28 16L18.5 18.5L16 28L13.5 18.5L4 16L13.5 13.5L16 4Z" fill="#DFC075" />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
            GABON STUDIO
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#E5DFD3]">
          <button
            type="button"
            onClick={onOpenTemplates}
            className="hover:text-[#DFC075] transition-colors whitespace-nowrap shrink-0"
          >
            {t.tabTemplates}
          </button>
          <button
            type="button"
            onClick={() => onStartWorkshop('tree')}
            className="hover:text-[#DFC075] transition-colors whitespace-nowrap shrink-0"
          >
            {t.workshopsTitle}
          </button>
          <button
            type="button"
            onClick={onOpenProjects}
            className="hover:text-[#DFC075] transition-colors whitespace-nowrap shrink-0"
          >
            {t.projectsTitle} ({savedProjects.length})
          </button>
          <div className="flex items-center gap-1 pl-3 border-l border-white/15">
            {(['eu', 'es', 'en'] as Language[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLang(code)}
                className={`px-2 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                  lang === code ? 'bg-[#DFC075] text-[#0E2F24] font-semibold' : 'text-white/75 hover:text-white'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onCreateBlank}
            className="px-4 py-2 text-xs font-semibold rounded-lg transition-transform active:scale-95 whitespace-nowrap shrink-0"
            style={{ backgroundColor: '#DFC075', color: '#0E2F24' }}
          >
            {t.openEditorNow}
          </button>
        </div>
      </header>

      {/* Main Festive Atelier Content */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-8 lg:py-10 space-y-11">
        {/* Hero Split: Playful Copy + Illustrated Storybook Stage */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              <span className="font-semibold" style={{ color: 'var(--accent-primary)' }}>{t.brandSub}</span>
              <span aria-hidden="true">·</span>
              <span>{t.noAccountNeeded}</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.95rem] font-semibold leading-[1.09] tracking-tight text-balance">
              {t.welcomeHeroTitle}
            </h1>

            <p className="text-base leading-relaxed max-w-xl" style={{ color: 'var(--text-secondary)' }}>
              {t.welcomeHeroDesc}
            </p>

            {/* Primary CTA + Secondary + Studio Mode */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onCreateBlank}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold text-white shadow-lg transition-all hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <Plus className="w-4 h-4" />
                {t.actionCreateCard}
              </button>

              <button
                type="button"
                onClick={onOpenTemplates}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold border transition-all hover:-translate-y-0.5 whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-panel-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <LayoutGrid className="w-4 h-4" />
                {t.actionStartTemplate}
              </button>

              <div
                className="inline-flex items-center p-1 rounded-xl border"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => onChangeTheme('magic')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    theme === 'magic' ? 'bg-[#0E2F24] text-[#FAF7F0]' : ''
                  }`}
                >
                  {t.modeMagic}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('elegant')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    theme === 'elegant' ? 'bg-[#DFC075] text-[#11151B]' : ''
                  }`}
                >
                  {t.modeElegant}
                </button>
              </div>
            </div>

            {/* Clean unboxed atelier capabilities */}
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{TEMPLATES_CATALOG.length} plantillas editables</span>
              <span aria-hidden="true">·</span>
              <span>{CHARACTER_STYLE_GROUPS.length} estilos de ilustración</span>
              <span aria-hidden="true">·</span>
              <span>15 pinceles mágicos</span>
              <span aria-hidden="true">·</span>
              <span>PNG, GIF, Vídeo y PDF</span>
            </div>
          </div>

          {/* Right Column: Interactive Storybook Character Atelier Stage */}
          <div className="lg:col-span-6">
            <div
              className="relative h-full min-h-[380px] rounded-2xl overflow-hidden border flex flex-col justify-between p-5"
              style={{
                background: 'radial-gradient(circle at 50% 30%, #1F4E3E 0%, #0E2A23 55%, #0A1822 100%)',
                borderColor: 'rgba(223, 192, 117, 0.35)',
                boxShadow: '0 22px 48px rgba(10, 26, 20, 0.28)',
              }}
            >
              {/* Soft warm starlight bokeh & golden arch accent */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-60"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 18% 22%, rgba(248,215,120,0.4) 0, rgba(248,215,120,0) 2px), radial-gradient(circle at 82% 18%, rgba(255,255,255,0.75) 0, rgba(255,255,255,0) 2px), radial-gradient(circle at 68% 36%, rgba(248,215,120,0.5) 0, rgba(248,215,120,0) 2.5px), radial-gradient(circle at 30% 42%, rgba(255,255,255,0.6) 0, rgba(255,255,255,0) 1.8px)',
                }}
              />

              {/* Top Row: Spotlight Character Title + Instant Create Button */}
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#DFC075]">
                    {spotlightStyleMeta
                      ? lang === 'eu'
                        ? spotlightStyleMeta.eu
                        : lang === 'en'
                        ? spotlightStyleMeta.en
                        : spotlightStyleMeta.es
                      : 'Taller ilustrado'}
                  </div>
                  <div className="font-display text-lg font-semibold text-[#FAF7F0] truncate">
                    {lang === 'eu'
                      ? spotlightAsset.nameEu
                      : lang === 'en'
                      ? spotlightAsset.nameEn
                      : spotlightAsset.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openTemplateForCharacter(spotlightAsset.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-transform hover:scale-[1.02] active:scale-95 whitespace-nowrap shrink-0"
                  style={{ backgroundColor: '#DFC075', color: '#0E2F24' }}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {lang === 'eu' ? 'Erabili postalean' : lang === 'en' ? 'Design with me' : 'Crear con este personaje'}
                </button>
              </div>

              {/* Artistic Drawing Style Selector Tabs */}
              <div className="relative z-10 flex flex-wrap items-center gap-1 pt-2">
                <button
                  type="button"
                  onClick={() => handleSelectStyleFilter('all')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    styleFilter === 'all'
                      ? 'bg-[#DFC075] text-[#0E2F24]'
                      : 'bg-white/8 text-[#E5DFD3] hover:bg-white/15'
                  }`}
                >
                  {lang === 'eu' ? 'Guztiak' : lang === 'en' ? 'All styles' : 'Todos'}
                </button>
                {CHARACTER_STYLE_GROUPS.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => handleSelectStyleFilter(grp.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      styleFilter === grp.id
                        ? 'bg-[#DFC075] text-[#0E2F24] font-semibold'
                        : 'bg-white/8 text-[#E5DFD3] hover:bg-white/15'
                    }`}
                  >
                    {lang === 'eu' ? grp.shortEu : lang === 'en' ? grp.shortEn : grp.shortEs}
                  </button>
                ))}
              </div>

              {/* Center Stage: Trio Spotlight with Crisp Transparent Storybook Illustrations */}
              <div className="relative z-10 flex-1 flex items-end justify-center py-2">
                {/* Warm candlelit halo behind featured character */}
                <div
                  aria-hidden="true"
                  className="absolute bottom-4 w-56 h-56 rounded-full blur-2xl opacity-35"
                  style={{ background: 'radial-gradient(circle, #F5CF72 0%, rgba(245,207,114,0) 70%)' }}
                />
                <div className="relative flex items-end justify-center gap-2 sm:gap-4 w-full">
                  {showcaseChars
                    .filter((c) => c && c.id !== spotlightAsset.id)
                    .slice(0, 1)
                    .map((sideLeft) =>
                      sideLeft ? (
                        <button
                          key={sideLeft.id}
                          type="button"
                          onClick={() => setSpotlightId(sideLeft.id)}
                          aria-label={sideLeft.name}
                          className="w-28 h-36 sm:w-32 sm:h-40 opacity-85 hover:opacity-100 transition-transform hover:-translate-y-1 shrink-0"
                        >
                          <AssetPreviewImg
                            asset={sideLeft}
                            alt={sideLeft.name}
                            className="w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]"
                          />
                        </button>
                      ) : null
                    )}

                  <div className="w-44 h-56 sm:w-48 sm:h-60 transition-transform duration-300 hover:scale-[1.03] shrink-0">
                    <AssetPreviewImg
                      asset={spotlightAsset}
                      alt={spotlightAsset.name}
                      className="w-full h-full object-contain drop-shadow-[0_16px_28px_rgba(0,0,0,0.55)]"
                    />
                  </div>

                  {showcaseChars
                    .filter((c) => c && c.id !== spotlightAsset.id)
                    .slice(1, 2)
                    .map((sideRight) =>
                      sideRight ? (
                        <button
                          key={sideRight.id}
                          type="button"
                          onClick={() => setSpotlightId(sideRight.id)}
                          aria-label={sideRight.name}
                          className="w-28 h-36 sm:w-32 sm:h-40 opacity-85 hover:opacity-100 transition-transform hover:-translate-y-1 shrink-0"
                        >
                          <AssetPreviewImg
                            asset={sideRight}
                            alt={sideRight.name}
                            className="w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]"
                          />
                        </button>
                      ) : null
                    )}
                </div>
              </div>

              {/* Interactive Character Selector Bar */}
              <div
                className="relative z-10 grid gap-1.5 pt-2 border-t border-white/10"
                style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(showcaseChars.length, 2), 7)}, minmax(0, 1fr))` }}
              >
                {showcaseChars.map((ch) => {
                  const active = ch.id === spotlightAsset.id;
                  const shortLabel = SHORT_CHAR_LABELS[ch.id] || ch.name.split(' ')[0];
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSpotlightId(ch.id)}
                      className={`flex flex-col items-center p-1.5 rounded-xl transition-all ${
                        active
                          ? 'bg-[#DFC075]/22 ring-1 ring-[#DFC075]'
                          : 'bg-white/5 hover:bg-white/12'
                      }`}
                    >
                      <div className="w-10 h-11">
                        <AssetPreviewImg asset={ch} alt={ch.name} className="w-full h-full object-contain" />
                      </div>
                      <span className="text-[10px] font-medium text-[#FAF7F0] truncate w-full text-center mt-0.5">
                        {shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Joyful Quick-Start Studio Actions Row */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">
              {lang === 'eu'
                ? 'Zer sortu nahi duzu gaur?'
                : lang === 'en'
                ? 'What would you like to create today?'
                : '¿Qué quieres crear hoy?'}
            </h2>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {lang === 'eu'
                ? 'Klik bakarrean tailerrera'
                : lang === 'en'
                ? 'Jump right in with one click'
                : 'Un clic y empieza a crear'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              {
                label: t.actionFreeDraw,
                sub: 'Acuarela, pincel y luz',
                icon: Brush,
                onClick: onStartFreeDraw,
                bg: 'linear-gradient(135deg, #124030 0%, #1C5D45 100%)',
              },
              {
                label: t.actionDecorateTree,
                sub: 'Bolas, estrella y luces',
                icon: Trees,
                onClick: () => onStartWorkshop('tree'),
                bg: 'linear-gradient(135deg, #16513A 0%, #237454 100%)',
              },
              {
                label: t.actionSnowglobe,
                sub: 'Cristal y nieve mágica',
                icon: Snowflake,
                onClick: () => onStartWorkshop('snowglobe'),
                bg: 'linear-gradient(135deg, #142B47 0%, #254D7A 100%)',
              },
              {
                label: t.actionPhotoCard,
                sub: 'Tu foto en una bola',
                icon: ImageIcon,
                onClick: onStartPhotoCard,
                bg: 'linear-gradient(135deg, #9C1928 0%, #C7293B 100%)',
              },
              {
                label: t.workshopSurprise,
                sub: 'Caja regalo animada',
                icon: Gift,
                onClick: () => onStartWorkshop('surprise'),
                bg: 'linear-gradient(135deg, #7C2229 0%, #A9303B 100%)',
              },
              {
                label: `${t.actionMyProjects} (${savedProjects.length})`,
                sub: 'Guardados en tu equipo',
                icon: FolderOpen,
                onClick: onOpenProjects,
                bg: 'linear-gradient(135deg, #76571B 0%, #A37B2C 100%)',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="group relative flex flex-col items-start justify-between p-4 rounded-2xl text-left text-[#FAF7F0] transition-all hover:-translate-y-1 hover:shadow-xl overflow-hidden"
                  style={{ background: item.bg, boxShadow: '0 8px 20px rgba(12, 28, 22, 0.14)' }}
                >
                  <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                    <Icon className="w-5 h-5 text-[#F8E2A6]" />
                  </span>
                  <div>
                    <div className="text-sm font-semibold leading-snug">{item.label}</div>
                    <div className="text-[11px] text-white/75 mt-0.5 leading-snug">{item.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Special Interactive Workshops Strip */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">{t.workshopsTitle}</h2>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              5 experiencias interactivas · Editables en el taller general
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { id: 'tree' as const, label: t.workshopTree, desc: 'Luces, bolas y fotos', icon: Trees },
              { id: 'snowman' as const, label: t.workshopSnowman, desc: 'Piezas y accesorios', icon: UserRound },
              { id: 'snowglobe' as const, label: t.workshopSnowglobe, desc: 'Cristal y botón agitar', icon: Snowflake },
              { id: 'surprise' as const, label: t.workshopSurprise, desc: 'Regalo animado', icon: Gift },
              { id: 'crafts' as const, label: t.workshopCrafts, desc: 'Fieltro, madera y washi', icon: Scissors },
            ].map((w) => {
              const Icon = w.icon;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onStartWorkshop(w.id)}
                  className="group flex flex-col items-start p-4 rounded-xl border text-left transition-all hover:-translate-y-0.5 hover:border-[#C9A24D]"
                  style={{
                    backgroundColor: 'var(--bg-panel-elevated)',
                    borderColor: 'var(--border-subtle)',
                    boxShadow: 'var(--shadow-soft)',
                  }}
                >
                  <span
                    className="w-9 h-9 rounded-lg flex items-center justify-center mb-2.5 transition-colors"
                    style={{ backgroundColor: 'rgba(201, 162, 77, 0.16)', color: 'var(--accent-gold)' }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-sm font-semibold">{w.label}</span>
                  <span className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                    {w.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Real Editable Visual Templates Showcase */}
        <section className="space-y-4 pb-8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">{t.featuredTemplates}</h2>
            <button
              type="button"
              onClick={onOpenTemplates}
              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
              style={{ color: 'var(--accent-gold)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ver las {TEMPLATES_CATALOG.length} plantillas editables
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {featured.map((tpl) => {
              const title = lang === 'eu' ? tpl.nameEu : lang === 'en' ? tpl.nameEn : tpl.name;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onSelectTemplate(tpl)}
                  className="group flex flex-col overflow-hidden rounded-2xl border text-left transition-all hover:-translate-y-1 hover:border-[#C9A24D]"
                  style={{
                    backgroundColor: 'var(--bg-panel-elevated)',
                    borderColor: 'var(--border-subtle)',
                    boxShadow: 'var(--shadow-soft)',
                  }}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#0E2F24]">
                    <TemplateThumb
                      template={tpl}
                      width={360}
                      height={270}
                      className="group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{title}</div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {tpl.categoryLabel} · 100% editable
                      </div>
                    </div>
                    <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--accent-gold)' }}>
                      Editar
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
