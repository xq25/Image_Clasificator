/**
 * Documento del paciente: tipo + número en un solo texto, como lo guarda ms-clasificator
 * (`^(TI|CC)\d{6,11}$`, ej. `CC12345678`). Los formularios piden el tipo y el número por separado.
 */
export const DOCUMENT_TYPES = [
  { value: 'CC', label: 'CC · Cédula de ciudadanía' },
  { value: 'TI', label: 'TI · Tarjeta de identidad' },
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number]['value'];

/** Solo el número: de 6 a 11 dígitos. */
export const DOCUMENT_NUMBER_PATTERN = /^\d{6,11}$/;
export const DOCUMENT_NUMBER_MESSAGE = 'Solo números, de 6 a 11 dígitos';

export function joinDocument(type: string, number: string): string {
  return `${type}${(number ?? '').trim()}`;
}

/** `CC12345678` → `{ type: 'CC', number: '12345678' }`. Si no empieza con un tipo conocido, tipo vacío. */
export function splitDocument(document: string | null | undefined): { type: DocumentType | ''; number: string } {
  const doc = (document ?? '').trim();
  const type = DOCUMENT_TYPES.find((t) => doc.startsWith(t.value))?.value ?? '';
  return { type, number: type ? doc.slice(type.length) : doc };
}
