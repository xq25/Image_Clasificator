/**
 * Marca medicalX · Hospital de Caldas (docs/diseno/DD-006).
 * Rutas de los logos según la variante configurada en config.ts (brandVariant).
 */
export type BrandVariant = 'base' | 'cafe';

export const BRAND_NAME = 'medicalX';
export const BRAND_FULL_NAME = 'medicalX · Hospital de Caldas';

const BASE = 'assets/images/brand';

/**
 * Logo horizontal (símbolo + nombre) o icono (símbolo en cuadrado redondeado).
 * `on` es el fondo sobre el que va: 'light' = texto oscuro, 'dark' = texto claro.
 */
export function brandAsset(kind: 'logo' | 'icono', on: 'light' | 'dark', variant: BrandVariant = 'base'): string {
  const suffix = variant === 'cafe' ? '-cafe' : '';
  return `${BASE}/medicalx-${kind}-${on}${suffix}.svg`;
}
