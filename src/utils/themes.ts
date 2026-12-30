export type ThemeId = 'indigo' | 'terracota' | 'salvia' | 'ciruela';
export type SidebarStyle = 'solid' | 'light';

export interface AtelierTheme {
  id: ThemeId;
  name: string;
  primary: string;
  primaryHover: string;
  canvas: string;
  sand: string;
  hairline: string;
  accent: string;
  accentSoft: string;
  swatch: string;
  heroImage: string;
}

export const ATELIER_THEMES: AtelierTheme[] = [
  {
    id: 'indigo',
    name: 'Índigo Taller',
    primary: '#1F364D',
    primaryHover: '#172A3C',
    canvas: '#F8F7F4',
    sand: '#F0EDE7',
    hairline: '#E5E2DC',
    accent: '#B5851B',
    accentSoft: '#FBF6E9',
    swatch: '#1F364D',
    heroImage: '/src/assets/images/basta_lu_atelier_clean_1798650023368.jpg',
  },
  {
    id: 'terracota',
    name: 'Terracota Lino',
    primary: '#7C3A2B',
    primaryHover: '#642D21',
    canvas: '#F9F5F1',
    sand: '#EFE6DE',
    hairline: '#E4D8CE',
    accent: '#4A6B5D',
    accentSoft: '#EEF3F0',
    swatch: '#7C3A2B',
    heroImage: '/src/assets/images/tienda_telas_accesorios_1798650002998.jpg',
  },
  {
    id: 'salvia',
    name: 'Salvia Botánica',
    primary: '#2B4C42',
    primaryHover: '#213B33',
    canvas: '#F5F7F5',
    sand: '#E7EDE9',
    hairline: '#D8E0DA',
    accent: '#A67F38',
    accentSoft: '#F8F3E8',
    swatch: '#2B4C42',
    heroImage: '/src/assets/images/curso_costura_basica_1798650003297.jpg',
  },
  {
    id: 'ciruela',
    name: 'Ciruela Seda',
    primary: '#4C2F4B',
    primaryHover: '#3C233B',
    canvas: '#F8F5F7',
    sand: '#EEE7EC',
    hairline: '#DFD6DD',
    accent: '#B07D2B',
    accentSoft: '#FBF4E7',
    swatch: '#4C2F4B',
    heroImage: '/src/assets/images/tienda_ropa_reciclada_1798650003201.jpg',
  },
];

const THEME_STORAGE_KEY = 'basta_lu_theme_v1';
const SIDEBAR_STORAGE_KEY = 'basta_lu_sidebar_v1';

export function loadSavedThemeId(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    if (raw && ATELIER_THEMES.some((t) => t.id === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'indigo';
}

export function loadSavedSidebarStyle(): SidebarStyle {
  try {
    const raw = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (raw === 'light' || raw === 'solid') return raw;
  } catch {
    // ignore storage errors
  }
  return 'solid';
}

export function saveThemePreferences(themeId: ThemeId, sidebarStyle: SidebarStyle): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
    localStorage.setItem(SIDEBAR_STORAGE_KEY, sidebarStyle);
  } catch {
    // ignore storage errors
  }
}

export function getThemeById(themeId: ThemeId): AtelierTheme {
  return ATELIER_THEMES.find((t) => t.id === themeId) || ATELIER_THEMES[0];
}

export function applyThemeToDocument(theme: AtelierTheme): void {
  const root = document.documentElement;
  root.style.setProperty('--color-indigo-atelier', theme.primary);
  root.style.setProperty('--color-indigo-hover', theme.primaryHover);
  root.style.setProperty('--color-linen', theme.canvas);
  root.style.setProperty('--color-sand', theme.sand);
  root.style.setProperty('--color-hairline', theme.hairline);
  root.style.setProperty('--color-ochre', theme.accent);
  root.style.setProperty('--color-ochre-soft', theme.accentSoft);
  root.style.setProperty('--theme-primary', theme.primary);
  root.style.setProperty('--theme-primary-hover', theme.primaryHover);
  root.style.setProperty('--theme-canvas', theme.canvas);
  root.style.setProperty('--theme-sand', theme.sand);
  root.style.setProperty('--theme-hairline', theme.hairline);
  root.style.setProperty('--theme-accent', theme.accent);
  root.style.setProperty('--theme-accent-soft', theme.accentSoft);
  document.body.style.backgroundColor = theme.canvas;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.primary);
}
