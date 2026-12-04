import { Injectable, signal } from '@angular/core';

/**
 * Imágenes pendientes de clasificar del doctor actual, por tipo de imagen (docs/diseno/DD-007).
 * El sidebar lo llena al cargarse y la pantalla de clasificación lo actualiza al clasificar,
 * así el contador del menú baja en vivo sin recargar.
 */
@Injectable({ providedIn: 'root' })
export class ClassificationQueueStore {
  private readonly counts = signal<Record<number, number>>({});

  /** Pendientes de un tipo; undefined si todavía no se conoce. */
  pending(imageTypeId: number): number | undefined {
    return this.counts()[imageTypeId];
  }

  set(imageTypeId: number, count: number): void {
    this.counts.update((c) => ({ ...c, [imageTypeId]: Math.max(0, count) }));
  }

  decrement(imageTypeId: number): void {
    const current = this.counts()[imageTypeId];
    if (current != null) this.set(imageTypeId, current - 1);
  }

  clear(): void {
    this.counts.set({});
  }
}
