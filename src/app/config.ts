import { BrandVariant } from './brand';

export interface AppSettings {
  dir: 'ltr' | 'rtl';
  theme: string;
  sidenavOpened: boolean;
  sidenavCollapsed: boolean;
  boxed: boolean;
  horizontal: boolean;
  activeTheme: string;
  /** Temporada estética activa: '' (ninguna), 'octubre-rosa', 'navidad'… Ver docs/diseno/README.md */
  activeSeason: string;
  /** Variante del logo: 'base' (granos azules) o 'cafe' (granos marrones). Ver docs/diseno/DD-006 */
  brandVariant: BrandVariant;
  language: string;
  cardBorder: boolean;
  navPos: 'side' | 'top';
}

export const defaults: AppSettings = {
  dir: 'ltr',
  theme: 'light',
  sidenavOpened: false,
  sidenavCollapsed: false,
  boxed: true,
  horizontal: false,
  cardBorder: false,
  activeTheme: 'medical_theme',
  activeSeason: '',
  brandVariant: 'base',
  language: 'en-us',
  navPos: 'side',
};
