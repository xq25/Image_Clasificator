import {
  Component, input, output, signal, effect,
  computed, HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

export interface TableColumn {
  key: string;
  label: string;
  formatter?: (value: any) => string;
}

export interface TableAction {
  label?: string;
  class?: string;
  action: string;
  icon?: string;
  /** Oculta el botón en las filas donde devuelve true (por ejemplo, roles del sistema). */
  hidden?: (row: any) => boolean;
}

@Component({
  selector: 'app-dynamic-table',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
  ],
  templateUrl: './dynamic-table.component.html',
  styleUrl: './dynamic-table.component.scss',
})
export class DynamicTableComponent {
  // ── Inputs existentes ──────────────────────────────────────────
  data        = input<any[]>([]);
  columns     = input<TableColumn[]>([]);
  actionButtons = input<TableAction[]>([]);

  /**
   * Key de la columna que se usa como título colapsable en móvil.
   * Si no se provee se usa la primera columna.
   */
  mobileKey = input<string>('');

  // ── Nuevos inputs ──────────────────────────────────────────────
  /** Número de filas por página. 0 = sin paginación. */
  pageSize  = input<number>(0);

  // ── Server-side pagination inputs ──────────────────────────────
  /** Activar modo paginación servidor (el componente padre gestiona las páginas) */
  serverPagination  = input<boolean>(false);
  /** Total de páginas que devuelve el servidor */
  serverTotalPages  = input<number>(1);
  /** Página actual (1-based) controlada por el padre en modo servidor */
  serverCurrentPage = input<number>(1);
  /** Total de elementos en el servidor */
  serverTotal       = input<number>(0);

  // ── Outputs ────────────────────────────────────────────────────
  actionClicked = output<{ action: string; row: any }>();
  /** Emite la página solicitada (0-based) en modo servidor */
  pageChange = output<number>();

  // ── Estado interno ─────────────────────────────────────────────
  displayedColumns = signal<string[]>([]);
  isMobile         = signal<boolean>(false);
  expandedRows     = signal<Set<any>>(new Set());

  currentPage = signal<number>(1);

  // ── Computed ───────────────────────────────────────────────────
  effectiveMobileKey = computed(() => {
    const key = this.mobileKey();
    return key ? key : (this.columns()[0]?.key ?? '');
  });

  collapsedColumns = computed(() =>
    this.columns().filter(c => c.key !== this.effectiveMobileKey())
  );

  filteredData = computed(() => this.data());

  /** Total de páginas (modo cliente) */
  clientTotalPages = computed(() => {
    const size = this.pageSize();
    if (!size) return 1;
    return Math.max(1, Math.ceil(this.filteredData().length / size));
  });

  /** Total de páginas efectivo (servidor o cliente) */
  effectiveTotalPages = computed(() =>
    this.serverPagination() ? this.serverTotalPages() : this.clientTotalPages()
  );

  /** Página actual efectiva (servidor o cliente) */
  effectiveCurrentPage = computed(() =>
    this.serverPagination() ? this.serverCurrentPage() : this.currentPage()
  );

  /** Datos de la página actual */
  pagedData = computed(() => {
    if (this.serverPagination()) return this.data();
    const size = this.pageSize();
    if (!size) return this.filteredData();
    const page  = Math.min(this.currentPage(), this.clientTotalPages());
    const start = (page - 1) * size;
    return this.filteredData().slice(start, start + size);
  });

  /** Array de números de página para el paginador */
  /**
   * Botones del paginador: primera, última y vecinas de la actual (máximo 7 con los saltos);
   * `null` marca un salto ("…"). Con muchas páginas no llena la pantalla, sobre todo en móvil.
   */
  pageNumbers = computed<(number | null)[]>(() => {
    const total = this.effectiveTotalPages();
    const current = this.effectiveCurrentPage();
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

  constructor() {
    this.checkMobile();

    effect(() => {
      const cols = this.columns().map(col => col.key);
      if (this.actionButtons().length > 0) cols.push('actions');
      this.displayedColumns.set(cols);
    });

    // Volver a la primera página cuando cambia el filtro o los datos
    effect(() => {
      this.filteredData(); // dependencia
      this.currentPage.set(1);
    });
  }

  @HostListener('window:resize')
  onResize() { this.checkMobile(); }

  private checkMobile(): void {
    this.isMobile.set(window.innerWidth <= 640);
  }

  // ── Paginación ─────────────────────────────────────────────────
  goToPage(page: number): void {
    if (this.serverPagination()) {
      this.pageChange.emit(page - 1); // 0-based para la API
      return;
    }
    const clamped = Math.max(1, Math.min(page, this.clientTotalPages()));
    this.currentPage.set(clamped);
  }

  prevPage(): void { this.goToPage(this.effectiveCurrentPage() - 1); }
  nextPage(): void { this.goToPage(this.effectiveCurrentPage() + 1); }

  // ── Filas móvil ────────────────────────────────────────────────
  toggleRow(row: any): void {
    const current = new Set(this.expandedRows());
    current.has(row) ? current.delete(row) : current.add(row);
    this.expandedRows.set(current);
  }

  isExpanded(row: any): boolean {
    return this.expandedRows().has(row);
  }

  // ── Acciones ───────────────────────────────────────────────────
  handleAction(action: string, row: any): void {
    this.actionClicked.emit({ action, row });
  }

  // ── Helpers ────────────────────────────────────────────────────
  getColumnLabel(key: string): string {
    return (
      this.columns().find(col => col.key === key)?.label ||
      key.charAt(0).toUpperCase() + key.slice(1)
    );
  }

  getCellValue(column: string, value: any): string {
    const col = this.columns().find(c => c.key === column);
    return col?.formatter ? col.formatter(value) : (value ?? '');
  }

  getInitials(name: string): string {
    if (!name) return '?';
    return name.trim().split(/\s+/).slice(0, 2)
      .map(w => w[0].toUpperCase()).join('');
  }

  /** Última fila visible en la página actual */
  pageEnd = computed(() => {
    if (this.serverPagination()) {
      return Math.min(this.serverCurrentPage() * this.data().length, this.serverTotal());
    }
    return Math.min(this.currentPage() * this.pageSize(), this.filteredData().length);
  });

}