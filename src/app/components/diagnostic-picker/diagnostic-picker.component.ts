import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs/operators';

import { MedicalDiagnosticService } from '@app/services/ms-clasificator/medical-diagnostic.service';
import { MedicalDiagnosticExtended } from '@app/models/ms-clasificator/MedicalDiagnostic/MedicalDiagnostic';

/**
 * Elegir un diagnóstico CIE-10 buscando en el servidor, por páginas: sirve con cualquier cantidad
 * de diagnósticos (el backend no da más de 100 por página, así que una lista cargada de una vez se queda corta).
 * "J70" busca por código; "neumonía", por nombre.
 */
@Component({
  selector: 'app-diagnostic-picker',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './diagnostic-picker.component.html',
  styleUrl: './diagnostic-picker.component.scss',
})
export class DiagnosticPickerComponent implements OnInit {
  /** Diagnóstico elegido (null: ninguno). */
  @Input() selected: MedicalDiagnosticExtended | null = null;
  @Input() placeholder = 'Buscar por código (J70) o nombre...';
  /** Fija la selección actual: no se puede quitar ni cambiar. */
  @Input() disabled = false;
  @Output() selectedChange = new EventEmitter<MedicalDiagnosticExtended | null>();

  private service = inject(MedicalDiagnosticService);
  private destroyRef = inject(DestroyRef);
  private query$ = new Subject<string>();
  private page = 0;

  query = signal('');
  results = signal<MedicalDiagnosticExtended[]>([]);
  last = signal(true);
  loading = signal(false);
  loadingMore = signal(false);

  ngOnInit(): void {
    this.query$.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      tap(() => { this.loading.set(true); this.page = 0; }),
      switchMap((q) => this.service.search(q, 0).pipe(
        catchError(() => of({ items: [] as MedicalDiagnosticExtended[], last: true })),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page) => {
      this.results.set(page.items);
      this.last.set(page.last);
      this.loading.set(false);
    });
    this.query$.next('');
  }

  onInput(value: string): void {
    this.query.set(value);
    this.query$.next(value.trim());
  }

  loadMore(): void {
    if (this.last() || this.loadingMore()) return;
    this.loadingMore.set(true);
    this.service.search(this.query().trim(), this.page + 1).subscribe({
      next: (page) => {
        this.page++;
        this.results.update((list) => [...list, ...page.items]);
        this.last.set(page.last);
        this.loadingMore.set(false);
      },
      error: () => this.loadingMore.set(false),
    });
  }

  select(d: MedicalDiagnosticExtended): void {
    this.selectedChange.emit(d);
  }

  clear(): void {
    if (this.disabled) return;
    this.selectedChange.emit(null);
  }
}
