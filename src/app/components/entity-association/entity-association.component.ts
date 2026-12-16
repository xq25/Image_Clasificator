import {
  Component,
  Input,
  OnInit,
  OnChanges,
  signal,
  computed,
  inject,
  DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, Subject, merge, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, switchMap, tap } from 'rxjs/operators';
import { SearchFn, SearchPage } from '@app/models/ms-clasificator';
import { apiErrorMessage } from '@app/models/ms-clasificator/ApiResponse';
import { ConfirmDeleteComponent } from '@app/components/confirm-delete/confirm-delete.component';

export interface AssociationConfig<T> {
  /** Clave del objeto que actúa como identificador único */
  idKey: keyof T;
  /** Clave del objeto que se muestra como etiqueta principal */
  labelKey: keyof T;
  /** Clave del objeto que se muestra como descripción secundaria (opcional) */
  descriptionKey?: keyof T;
  /** Icono Material para ítems ya asociados */
  associatedIcon?: string;
  /** Icono Material para ítems disponibles */
  availableIcon?: string;
  /** Título del panel izquierdo (asociados) */
  associatedPanelTitle?: string;
  /** Título del panel derecho (disponibles) */
  availablePanelTitle?: string;
  /** Placeholder del buscador */
  searchPlaceholder?: string;
  /** Título del diálogo al desasociar, p. ej. "Desasociar sub-diagnóstico" */
  disassociateTitle?: string;
  /** De qué se quita el ítem, para el mensaje: p. ej. "de este diagnóstico" */
  disassociateFrom?: string;
}

interface Toast {
  message: string;
  type: 'success' | 'error';
}

@Component({
  selector: 'app-entity-association',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MatInputModule,
    MatFormFieldModule,
    MatTooltipModule,
    ConfirmDeleteComponent,
  ],
  templateUrl: './entity-association.component.html',
  styleUrl: './entity-association.component.scss',
})
export class EntityAssociationComponent<T extends Record<string, any>>
  implements OnInit, OnChanges
{
  // ─── INPUTS ────────────────────────────────────────────────────────────────

  /** Todos los ítems posibles (universo completo) */
  @Input({ required: true }) allItems: T[] = [];

  /** Ítems ya asociados */
  @Input({ required: true }) associatedItems: T[] = [];

  /** Configuración de claves y etiquetas */
  @Input({ required: true }) config!: AssociationConfig<T>;

  /** Indica si se están cargando los ítems asociados */
  @Input() loadingAssociated = false;

  /** Indica si se están cargando todos los ítems */
  @Input() loadingAll = false;

  /**
   * Callback para asociar un ítem.
   * Debe retornar un Observable que emita al completarse.
   */
  @Input({ required: true }) onAssociate!: (item: T) => Observable<any>;

  /**
   * Callback para desasociar un ítem.
   * Debe retornar un Observable que emita al completarse.
   */
  @Input({ required: true }) onDisassociate!: (item: T) => Observable<any>;

  /**
   * Búsqueda en el servidor (opcional). Con ella el panel de disponibles busca mientras se escribe y
   * pagina con un paginador, en lugar de filtrar `allItems` en el navegador: sirve para catálogos grandes.
   */
  @Input() searchFn?: SearchFn<T>;

  // ─── STATE ─────────────────────────────────────────────────────────────────

  searchQuery = signal('');
  processingId = signal<any>(null);
  toast = signal<Toast | null>(null);

  protected _associated = signal<T[]>([]);
  private _all = signal<T[]>([]);

  private toastTimer: any;

  // Búsqueda en el servidor (solo con searchFn)
  private destroyRef = inject(DestroyRef);
  private query$ = new Subject<string>();
  private page$ = new Subject<number>();
  private _remote = signal<T[]>([]);
  /** Página actual de la búsqueda en el servidor (empieza en 0). */
  remotePage = signal(0);
  remoteTotalPages = signal(1);
  remoteTotalElements = signal<number | null>(null);
  remoteLoading = signal(false);

  /**
   * Botones del paginador (números desde 1): primera, última y las vecinas de la actual;
   * `null` marca un salto ("…") para no dibujar decenas de botones en catálogos grandes.
   */
  pageButtons = computed<(number | null)[]>(() => {
    const total = this.remoteTotalPages();
    const current = this.remotePage() + 1;
    const pages = [...new Set([1, current - 1, current, current + 1, total])]
      .filter((p) => p >= 1 && p <= total)
      .sort((a, b) => a - b);
    const buttons: (number | null)[] = [];
    pages.forEach((p, i) => {
      if (i > 0 && p - pages[i - 1] > 1) buttons.push(null);
      buttons.push(p);
    });
    return buttons;
  });

  // ─── LIFECYCLE ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this._associated.set(this.associatedItems);
    this._all.set(this.allItems);

    if (this.searchFn) {
      // Escribir vuelve a la página 1; el paginador pide otra página del mismo texto.
      merge(
        this.query$.pipe(debounceTime(300), distinctUntilChanged(), map((q) => ({ q, page: 0 }))),
        this.page$.pipe(map((page) => ({ q: this.searchQuery().trim(), page }))),
      ).pipe(
        tap(({ page }) => { this.remoteLoading.set(true); this.remotePage.set(page); }),
        switchMap(({ q, page }) => this.searchFn!(q, page).pipe(
          catchError(() => of({ items: [] as T[], last: true } as SearchPage<T>)),
          map((result) => ({ result, page })),
        )),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(({ result, page }) => {
        this._remote.set(result.items);
        // Sin total del servidor: al menos hasta la siguiente página mientras no sea la última
        this.remoteTotalPages.set(Math.max(1, result.totalPages ?? (result.last ? page + 1 : page + 2)));
        this.remoteTotalElements.set(result.totalElements ?? null);
        this.remoteLoading.set(false);
      });
      this.query$.next('');
    }
  }

  onSearchInput(value: string): void {
    this.searchQuery.set(value);
    if (this.searchFn) this.query$.next(value.trim());
  }

  /** Muestra la página `page` (desde 1) de la búsqueda en el servidor, en lugar de la actual. */
  goToPage(page: number): void {
    if (!this.searchFn || this.remoteLoading()) return;
    if (page < 1 || page > this.remoteTotalPages() || page === this.remotePage() + 1) return;
    this.page$.next(page - 1);
  }

  /** Cargando la lista de disponibles (primera página o catálogo completo). */
  get loadingAvailable(): boolean {
    return this.loadingAll || this.remoteLoading();
  }

  ngOnChanges(): void {
    this._associated.set(this.associatedItems);
    this._all.set(this.allItems);
  }

  // ─── COMPUTED ──────────────────────────────────────────────────────────────

  availableItems = computed(() => {
    const associatedIds = new Set(
      this._associated().map((item) => item[this.config.idKey])
    );
    // Con searchFn el servidor ya filtró por el texto; solo se quitan los ya asociados
    if (this.searchFn) {
      return this._remote().filter((item) => !associatedIds.has(item[this.config.idKey]));
    }
    const query = this.searchQuery().toLowerCase();
    return this._all().filter((item) => {
      const isAssociated = associatedIds.has(item[this.config.idKey]);
      const label = String(item[this.config.labelKey] ?? '').toLowerCase();
      return !isAssociated && (!query || label.includes(query));
    });
  });

  // ─── ACCIONES ──────────────────────────────────────────────────────────────

  associate(item: T): void {
    const id = item[this.config.idKey];
    if (this.processingId() === id) return;

    this.processingId.set(id);

    this.onAssociate(item).subscribe({
      next: () => {
        this._associated.update((list) => [...list, item]);
        this.showToast(
          `"${item[this.config.labelKey]}" asociado exitosamente`,
          'success'
        );
        this.processingId.set(null);
      },
      error: (err) => {
        // El backend explica el motivo (ApiResponse.message); el texto fijo solo si no llega
        this.showToast(
          apiErrorMessage(err, `Error al asociar "${item[this.config.labelKey]}"`),
          'error'
        );
        this.processingId.set(null);
      },
    });
  }

  /** Ítem que espera confirmación para desasociarse (diálogo app-confirm-delete); null = cerrado. */
  pendingDisassociate = signal<T | null>(null);

  disassociate(item: T): void {
    if (this.processingId() === item[this.config.idKey]) return;
    this.pendingDisassociate.set(item);
  }

  disassociateMessage(item: T): string {
    const desc = this.getDescription(item);
    const from = this.config.disassociateFrom ? ` ${this.config.disassociateFrom}` : '';
    return `¿Quitar «${this.getLabel(item)}»${desc ? ` (${desc})` : ''}${from}?`;
  }

  cancelDisassociate(): void {
    this.pendingDisassociate.set(null);
  }

  confirmDisassociate(): void {
    const item = this.pendingDisassociate();
    this.pendingDisassociate.set(null);
    if (!item) return;

    const id = item[this.config.idKey];
    const label = item[this.config.labelKey];
    this.processingId.set(id);

    this.onDisassociate(item).subscribe({
      next: () => {
        this._associated.update((list) =>
          list.filter((i) => i[this.config.idKey] !== id)
        );
        this.showToast(`"${label}" desasociado exitosamente`, 'success');
        this.processingId.set(null);
      },
      error: (err) => {
        // P. ej. "No se puede remover este sub-diagnóstico porque está asignado a una categoría dentro de un dataset."
        this.showToast(apiErrorMessage(err, `Error al desasociar "${label}"`), 'error');
        this.processingId.set(null);
      },
    });
  }

  // ─── HELPERS ───────────────────────────────────────────────────────────────

  getLabel(item: T): string {
    return String(item[this.config.labelKey] ?? '');
  }

  getDescription(item: T): string {
    if (!this.config.descriptionKey) return '';
    return String(item[this.config.descriptionKey] ?? '');
  }

  getId(item: T): any {
    return item[this.config.idKey];
  }

  get associatedPanelTitle(): string {
    return this.config.associatedPanelTitle ?? 'Asociados';
  }

  get availablePanelTitle(): string {
    return this.config.availablePanelTitle ?? 'Disponibles';
  }

  get associatedIcon(): string {
    return this.config.associatedIcon ?? 'link';
  }

  get availableIcon(): string {
    return this.config.availableIcon ?? 'add_link';
  }

  get searchPlaceholder(): string {
    return this.config.searchPlaceholder ?? 'Buscar...';
  }

  private showToast(message: string, type: 'success' | 'error'): void {
    this.toast.set({ message, type });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3000);
  }
}
