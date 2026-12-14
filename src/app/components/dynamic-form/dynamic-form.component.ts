import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, ValidatorFn } from '@angular/forms';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { SearchFn } from '@app/models/ms-clasificator';
import { AutocompleteFieldComponent } from './autocomplete-field.component';

// =========================
// INTERFACES
// =========================

export interface FieldConfig {
  name: string;
  label?: string;
  type?: 'text' | 'email' | 'number' | 'password' | 'date' | 'select' | 'file' | 'textarea' | 'autocomplete';
  options?: { value: any; label: string }[];
  validators?: ValidatorFn[];
  disabled?: boolean;
  hidden?: boolean;
  placeholder?: string;
  fullWidth?: boolean;
  /** Mensaje cuando no cumple `Validators.pattern`. */
  patternMessage?: string;

  // ── Solo para type 'autocomplete' (catálogos grandes: busca en el servidor por páginas) ──
  /** Búsqueda en el servidor por texto y página. */
  search?: SearchFn<any>;
  /** Texto de cada opción. */
  optionLabel?: (item: any) => string;
  /** Valor que se guarda al elegir una opción (por defecto `item.id`). */
  optionValue?: (item: any) => any;
  /** Opciones que no se muestran (por ejemplo, el propio registro). */
  exclude?: (item: any) => boolean;
  /** Texto del valor que ya tiene el campo al editar. */
  initialLabel?: string;
}

export interface DynamicFormConfig {
  mode: 1 | 2 | 3;   // 1=create, 2=update, 3=send
  fields: FieldConfig[];
  model?: any;
}

@Component({
  selector: 'app-dynamic-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatButtonModule,
    MatCardModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatIconModule,
    AutocompleteFieldComponent,
  ],
  templateUrl: './dynamic-form.component.html',
  styleUrl: './dynamic-form.component.scss',
})
export class DynamicFormComponent implements OnInit {

  @Input() config!: DynamicFormConfig;
  @Output() formSubmit = new EventEmitter<any>();
  @Output() formCancel = new EventEmitter<void>();

  form: FormGroup = new FormGroup({});
  previewUrls: Record<string, SafeUrl> = {};
  submitting = false;
  /** Error del servidor al guardar: se muestra en el formulario hasta que se cambie algún campo. */
  serverError: string | null = null;

  readonly MODE_CREATE = 1;
  readonly MODE_UPDATE = 2;
  readonly MODE_SEND   = 3;

  constructor(
    private fb: FormBuilder,
    private sanitizer: DomSanitizer,
  ) {}

  ngOnInit(): void {
    if (!this.config) return;
    this.buildForm();
  }

  // ── Construcción del formulario ───────────────────────────────
  buildForm(): void {
    this.submitting = false;
    this.serverError = null;
    this.form = this.fb.group({});

    for (const field of this.config.fields) {
      if (field.hidden) continue;
      if (this.config.mode === this.MODE_CREATE && field.name === 'id') continue;

      const initialValue = this.config.model ? (this.config.model[field.name] ?? '') : '';
      const control = this.fb.control(initialValue, field.validators ?? []);

      const shouldDisable =
        this.config.mode === this.MODE_SEND ||
        (this.config.mode === this.MODE_UPDATE && field.name === 'id') ||
        field.disabled === true;

      if (shouldDisable) control.disable();

      this.form.addControl(field.name, control);
    }

    // Tras un error del servidor el botón queda bloqueado: al cambiar cualquier campo se borra el error
    // y se puede reenviar. Así no se manda otra vez lo mismo que el servidor ya rechazó.
    this.form.valueChanges.subscribe(() => {
      this.serverError = null;
      this.submitting = false;
    });
  }

  /**
   * Lo llama la pantalla en el `error` del guardado: muestra el mensaje dentro del formulario
   * (el aviso de la pantalla queda detrás del panel). El botón sigue bloqueado hasta que se cambie un campo.
   */
  showError(message: string): void {
    this.serverError = message;
  }

  // ── Submit / Cancel ───────────────────────────────────────────
  onSubmit(): void {
    if (this.form.invalid || this.submitting) return;
    this.submitting = true;
    const raw = this.form.getRawValue();
    this.formSubmit.emit(raw);
  }

  onCancel(): void {
    this.formCancel.emit();
  }

  // ── Archivos ──────────────────────────────────────────────────
  onFileSelected(event: any, fieldName: string): void {
    const file = event.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    this.previewUrls[fieldName] = this.sanitizer.bypassSecurityTrustUrl(url);
    this.form.get(fieldName)?.setValue(file);
  }

  // ── Utilidades ────────────────────────────────────────────────
  getVisibleFields(): FieldConfig[] {
    return this.config.fields.filter(f => {
      if (f.hidden) return false;
      if (this.config.mode === this.MODE_CREATE && f.name === 'id') return false;
      return true;
    });
  }

  getLabel(field: FieldConfig): string {
    return field.label
      ?? field.name.charAt(0).toUpperCase() + field.name.slice(1).replace(/_/g, ' ');
  }

  getModeTitle(): string {
    if (this.config.mode === this.MODE_CREATE) return 'Crear registro';
    if (this.config.mode === this.MODE_SEND)   return 'Enviar registro';
    return 'Actualizar registro';
  }

  isCreateMode(): boolean { return this.config.mode === this.MODE_CREATE; }
  isUpdateMode(): boolean { return this.config.mode === this.MODE_UPDATE; }
  isModeSend():   boolean { return this.config.mode === this.MODE_SEND;   }
}