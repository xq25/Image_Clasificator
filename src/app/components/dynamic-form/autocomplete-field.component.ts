import { Component, DestroyRef, Input, OnInit, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs/operators';

import type { FieldConfig } from './dynamic-form.component';

/** Opción del final de la lista que pide la siguiente página. */
const LOAD_MORE = { __loadMore: true } as const;

/**
 * Campo `autocomplete` de dynamic-form: busca en el servidor mientras se escribe (`field.search`),
 * por páginas con "Cargar más", y guarda en el control el valor de la opción elegida
 * (`field.optionValue`, por defecto `id`). Con la ✕ se deja vacío (''). Al editar, `field.initialLabel`
 * es el texto del valor que ya tiene.
 */
@Component({
  selector: 'app-autocomplete-field',
  standalone: true,
  imports: [ReactiveFormsModule, MatAutocompleteModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <mat-form-field appearance="outline" class="w-full">
      <mat-label>{{ label }}
        @if (required) { <span class="text-red-500 ml-1">*</span> }
      </mat-label>
      <input matInput [formControl]="text" [matAutocomplete]="auto" [placeholder]="field.placeholder ?? ''"
             (blur)="restoreLabel()" />
      @if (loading()) {
        <mat-icon matSuffix class="autocomplete-hint">hourglass_empty</mat-icon>
      } @else if (text.value) {
        <button mat-icon-button matSuffix type="button" (click)="clear()" aria-label="Quitar">
          <mat-icon>close</mat-icon>
        </button>
      } @else {
        <mat-icon matSuffix class="autocomplete-hint">search</mat-icon>
      }
      <mat-autocomplete #auto="matAutocomplete" (optionSelected)="pick($event.option.value)">
        @for (item of results(); track $index) {
          <mat-option [value]="item">{{ labelOf(item) }}</mat-option>
        }
        @if (!loading() && results().length === 0) {
          <mat-option disabled>Sin resultados</mat-option>
        }
        @if (!last()) {
          <mat-option [value]="loadMoreOption" class="autocomplete-more">
            <mat-icon>expand_more</mat-icon> Cargar más
          </mat-option>
        }
      </mat-autocomplete>
      @if (control.invalid && control.touched && control.errors?.['required']) {
        <mat-error>Este campo es obligatorio</mat-error>
      }
    </mat-form-field>
  `,
})
export class AutocompleteFieldComponent implements OnInit {
  @Input({ required: true }) field!: FieldConfig;
  @Input({ required: true }) control!: FormControl;
  @Input() label = '';
  @Input() required = false;

  private destroyRef = inject(DestroyRef);
  private trigger = viewChild(MatAutocompleteTrigger);
  private query$ = new Subject<string>();
  private page = 0;
  /** Texto del valor guardado en el control (para volver a mostrarlo si se escribe y no se elige nada). */
  private currentLabel = '';

  readonly loadMoreOption = LOAD_MORE;
  text = new FormControl<any>('');
  results = signal<any[]>([]);
  last = signal(true);
  loading = signal(false);

  ngOnInit(): void {
    this.currentLabel = this.control.value ? (this.field.initialLabel ?? String(this.control.value)) : '';
    this.text.setValue(this.currentLabel, { emitEvent: false });
    if (this.control.disabled) this.text.disable({ emitEvent: false });

    this.query$.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      tap(() => { this.loading.set(true); this.page = 0; }),
      switchMap((q) => this.field.search!(q, 0).pipe(catchError(() => of({ items: [], last: true })))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page) => {
      this.results.set(this.visible(page.items));
      this.last.set(page.last);
      this.loading.set(false);
    });

    // Solo el texto que se escribe busca; elegir una opción pone un objeto en `text`
    this.text.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => {
      if (typeof v === 'string') this.query$.next(v.trim());
    });
    this.query$.next('');
  }

  labelOf(item: any): string {
    return this.field.optionLabel ? this.field.optionLabel(item) : String(item?.name ?? item?.id ?? '');
  }

  pick(item: any): void {
    if (item === LOAD_MORE) {
      this.text.setValue(this.typedQuery(), { emitEvent: false });
      this.loadMore();
      return;
    }
    const value = this.field.optionValue ? this.field.optionValue(item) : item?.id;
    this.currentLabel = this.labelOf(item);
    this.text.setValue(this.currentLabel, { emitEvent: false });
    this.control.setValue(value);
    this.control.markAsDirty();
    this.control.markAsTouched();
  }

  clear(): void {
    this.currentLabel = '';
    this.text.setValue('');
    this.control.setValue('');
    this.control.markAsDirty();
    this.control.markAsTouched();
  }

  /** Si se escribió y se salió sin elegir, vuelve a mostrar el valor guardado. */
  restoreLabel(): void {
    setTimeout(() => {
      if (this.trigger()?.panelOpen) return;
      if (this.text.value !== this.currentLabel) this.text.setValue(this.currentLabel, { emitEvent: false });
      this.control.markAsTouched();
    }, 150);
  }

  private loadMore(): void {
    this.loading.set(true);
    this.field.search!(this.typedQuery(), this.page + 1).subscribe({
      next: (page) => {
        this.page++;
        this.results.update((list) => [...list, ...this.visible(page.items)]);
        this.last.set(page.last);
        this.loading.set(false);
        setTimeout(() => this.trigger()?.openPanel());
      },
      error: () => this.loading.set(false),
    });
  }

  private typedQuery(): string {
    const v = this.text.value;
    return typeof v === 'string' && v !== this.currentLabel ? v.trim() : '';
  }

  private visible(items: any[]): any[] {
    return this.field.exclude ? items.filter((i) => !this.field.exclude!(i)) : items;
  }
}
