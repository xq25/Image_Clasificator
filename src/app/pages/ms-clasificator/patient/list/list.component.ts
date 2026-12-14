import { Component, OnInit, signal, inject, ChangeDetectorRef, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { DynamicTableComponent, TableColumn, TableAction } from '@app/components/dynamic-table/dynamic-table.component';
import { DynamicFormComponent, DynamicFormConfig } from '@app/components/dynamic-form/dynamic-form.component';
import { EntityDetailComponent, EntityDetailConfig, DetailSectionConfig } from '@app/components/entity-detail/entity-detail.component';
import { ConfirmDeleteComponent } from '@app/components/confirm-delete/confirm-delete.component';
import { PatientService } from '@app/services/ms-clasificator/patient.service';
import { UserService } from '@app/services/ms-security/user-service';
import { PermissionCheckService } from '@app/services/ms-security/permission-check.service';
import { SecurityService } from '@app/services/ms-security/security';
import { Patient, PatientExtended, Sex } from '@app/models/ms-clasificator/Patient/Patient';
import { extractContent, extractPaginationMeta } from '@app/models/ms-clasificator/Pagination';
import { User } from '@app/models/User';
import { DOCUMENT_TYPES, DOCUMENT_NUMBER_PATTERN, DOCUMENT_NUMBER_MESSAGE, joinDocument, splitDocument } from '@app/models/document-id';
import { BottomSheetComponent } from '@app/components/bottom-sheet/bottom-sheet.component';

interface Toast {
  message: string;
  type: 'success' | 'error';
}

@Component({
  selector: 'app-list',
  standalone: true,
  imports: [
    BottomSheetComponent,
    CommonModule,
    DynamicTableComponent,
    DynamicFormComponent,
    EntityDetailComponent,
    ConfirmDeleteComponent,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
})
export class ListComponent implements OnInit {

  /** Formulario del panel: se libera tras un error para poder reintentar. */
  private dynamicForm = viewChild(DynamicFormComponent);

  private initialPath = '/patients';
  private cdr = inject(ChangeDetectorRef);

  // ─── PERMISOS (F-7) ───────────────────────────────────────────────────────────
  // Elegir el usuario ligado, y por eso crear, es de quien puede listar usuarios: GET /api/users
  // es solo de administradores (ADR-008). Un doctor edita los demás datos y el userId se conserva.
  private permissions = inject(PermissionCheckService);
  private security    = inject(SecurityService);
  canPickUser = toSignal(
    this.permissions.can({ url: '/api/users', method: 'GET' }, this.security.activeToken),
    { initialValue: false },
  );
  private toastTimer: any;
  private readonly sexOptions = Object.values(Sex).map(v => ({ value: v, label: v }));

  // ─── TABLE STATE ──────────────────────────────────────────────────────────────
  readonly PAGE_SIZE = 10;
  patients      = signal<Patient[]>([]);
  currentPage   = signal(0);
  totalPages    = signal(1);
  totalElements = signal(0);
  loading       = signal(true);
  searchQuery   = signal('');
  private searchTimer: any;

  // ─── PANEL STATE ──────────────────────────────────────────────────────────────
  panelOpen       = signal(false);
  panelLoading    = signal(false);
  isViewMode      = signal(false);
  formConfig      = signal<DynamicFormConfig | null>(null);
  detailConfig    = signal<EntityDetailConfig | null>(null);
  currentPatientId = signal<number | null>(null);
  toast           = signal<Toast | null>(null);

  // ─── CONFIRM DELETE ───────────────────────────────────────────────────────────
  showDeleteConfirm   = signal(false);
  deleteTargetId      = signal<number | null>(null);
  deleteConfirmMessage = signal('');

  // ─── TABLE CONFIG ─────────────────────────────────────────────────────────────
  columns: TableColumn[] = [
    { key: 'id',       label: 'ID'                  },
    { key: 'document', label: 'Documento'            },
    { key: 'dob',      label: 'Fecha de Nacimiento', formatter: (v) => {
          if (!v) return '—';
          const [y, m, d] = String(v).split('T')[0].split('-');
          return `${d}/${m}/${y}`;
        } },
    { key: 'sex',      label: 'Sexo'                },
    { key: 'userId',   label: 'ID Usuario'          },
  ];

  actionButtons: TableAction[] = [
    { action: 'view',         icon: 'visibility',  class: 'btn-view'     },
    { action: 'edit',         icon: 'edit',        class: 'btn-edit'     },
    { action: 'delete',       icon: 'delete',      class: 'btn-delete'   },
    { action: 'view-records', icon: 'description', class: 'btn-clinical' },
  ];

  constructor(
    private router: Router,
    private patientService: PatientService,
    private userService: UserService,
  ) {}

  ngOnInit(): void {
    this.loadPatients();
  }

  // ─── CARGA DE TABLA ───────────────────────────────────────────────────────────

  onSearchChange(query: string): void {
    this.searchQuery.set(query);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadPatients(0), 400);
  }

  loadPatients(page = this.currentPage()): void {
    this.loading.set(true);
    const q = this.searchQuery().trim();
    const req$ = q
      ? this.patientService.searchByDocument(q, { page, size: this.PAGE_SIZE })
      : this.patientService.findAll({ page, size: this.PAGE_SIZE });

    req$.subscribe({
      next: (response) => {
        this.patients.set(extractContent(response.data));
        const meta = extractPaginationMeta(response.data);
        this.totalPages.set(meta.totalPages);
        this.totalElements.set(meta.totalElements);
        this.currentPage.set(page);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  onPageChange(apiPage: number): void {
    this.loadPatients(apiPage);
  }

  // ─── ACCIONES DE TABLA ────────────────────────────────────────────────────────

  handleAction(event: any): void {
    const { action, row } = event;
    switch (action) {
      case 'view':         this.openView(row.id);   break;
      case 'edit':         this.openEdit(row.id);   break;
      case 'delete':       this.openDeleteConfirm(row.id, row.document); break;
      case 'view-records': this.router.navigate([`/clinical-records/patient/${row.document}/records`]); break;
    }
  }

  // ─── APERTURA DEL PANEL ───────────────────────────────────────────────────────

  openCreate(): void {
    // Crear liga un usuario: solo quien puede elegirlo (el botón tampoco se muestra).
    if (!this.canPickUser()) return;

    this.panelLoading.set(true);
    this.panelOpen.set(true);
    this.isViewMode.set(false);

    this.withUsers((users) => {
      this.buildFormConfig(1, null, users);
      this.panelLoading.set(false);
      this.cdr.detectChanges();
    });
  }

  openView(patientId: number): void {
    this.panelLoading.set(true);
    this.panelOpen.set(true);
    this.isViewMode.set(true);
    this.currentPatientId.set(patientId);

    this.patientService.findById(patientId).subscribe({
      next: (response) => {
        const patient = response.data ?? null;
        if (!patient) { this.closePanel(); return; }

        this.detailConfig.set({
          title:    'Detalle del Paciente',
          subtitle: patient.document,
          icon:     'person',
          data:     patient,
          fields: [
            { key: 'id',       label: 'ID',                   icon: 'tag'        },
            { key: 'document', label: 'Documento',            icon: 'badge'      },
            { key: 'dob',      label: 'Fecha de Nacimiento',  icon: 'cake'       },
            { key: 'sex',      label: 'Sexo',                 icon: 'wc'         },
            { key: 'userId',   label: 'ID de Usuario',        icon: 'manage_accounts' },
          ],
          primaryActionLabel: 'Editar',
          primaryActionIcon:  'edit',
          sections: this.buildDetailSections(patient),
        });

        this.panelLoading.set(false);
        this.cdr.detectChanges();
      },
      error: () => {
        this.showToast('Error al cargar el paciente', 'error');
        this.closePanel();
      },
    });
  }

  openEdit(patientId: number): void {
    this.panelLoading.set(true);
    this.panelOpen.set(true);
    this.isViewMode.set(false);

    this.patientService.findById(patientId).subscribe({
      next: (patientResponse) => {
        const patient = patientResponse.data ?? null;
        if (!patient) { this.closePanel(); return; }

        this.withUsers((users) => {
          this.buildFormConfig(2, patient, users);
          this.panelLoading.set(false);
          this.cdr.detectChanges();
        });
      },
      error: () => {
        this.showToast('Error al cargar el paciente', 'error');
        this.closePanel();
      },
    });
  }

  /** Usuarios para el selector: solo si puede elegirlos (admin); si no, el campo no se muestra. */
  private withUsers(next: (users: User[]) => void): void {
    if (!this.canPickUser()) { next([]); return; }
    this.userService.getUsers().subscribe({
      next: (response) => next(response.data ?? []),
      error: () => {
        this.showToast('Error al cargar el catálogo de usuarios', 'error');
        this.closePanel();
      },
    });
  }

  closePanel(): void {
    this.panelOpen.set(false);
    this.isViewMode.set(false);
    this.formConfig.set(null);
    this.detailConfig.set(null);
    this.currentPatientId.set(null);
    this.panelLoading.set(false);
  }

  // ─── FORM BUILDER ─────────────────────────────────────────────────────────────

  buildFormConfig(mode: 1 | 2, model: PatientExtended | null, users: User[]): void {
    const userOptions = users
      .filter(u => u.id)
      .map(u => ({ value: u.id, label: u.email || u.id || 'Sin correo' }));

    const userIdValue = model?.userInfo?.id ?? model?.userId ?? null;

    this.formConfig.set({
      mode,
      model: model ? { ...model, userId: userIdValue, ...this.documentParts(model.document) } : null,
      fields: [
        {
          name:   'id',
          label:  'ID',
          type:   'text',
          hidden: mode === 1,
        },
        // El documento se guarda como tipo + número (CC12345678); aquí se piden por separado.
        {
          name:        'documentType',
          label:       'Tipo de documento',
          type:        'select',
          placeholder: 'Selecciona el tipo',
          validators:  [Validators.required],
          options:     DOCUMENT_TYPES.map(t => ({ value: t.value, label: t.label })),
        },
        {
          name:           'documentNumber',
          label:          'Número de documento',
          type:           'text',
          placeholder:    'Ej: 12345678',
          validators:     [Validators.required, Validators.pattern(DOCUMENT_NUMBER_PATTERN)],
          patternMessage: DOCUMENT_NUMBER_MESSAGE,
        },
        {
          name:        'dob',
          label:       'Fecha de Nacimiento',
          type:        'date',
          placeholder: 'Selecciona la fecha de nacimiento',
          validators:  [Validators.required],
        },
        {
          name:       'sex',
          label:      'Sexo',
          type:       'select',
          placeholder: 'Selecciona el sexo',
          validators: [Validators.required],
          options:    this.sexOptions,
        },
        {
          name:        'userId',
          hidden: !this.canPickUser(),
          label:       'Usuario asociado',
          type:        'select',
          placeholder: 'Selecciona un usuario',
          validators:  [Validators.required],
          options:     userOptions,
          fullWidth:   true,
        },
      ],
    });
  }

  private documentParts(document: string | undefined): { documentType: string; documentNumber: string } {
    const { type, number } = splitDocument(document);
    return { documentType: type, documentNumber: number };
  }

  private buildDetailSections(patient: PatientExtended): DetailSectionConfig[] {
    const sections: DetailSectionConfig[] = [];

    if (patient.userInfo) {
      sections.push({
        title: 'Información del usuario',
        icon:  'manage_accounts',
        data:  { ...patient.userInfo, id: patient.userId },
        fields: [
          { key: 'id',    label: 'ID',     icon: 'badge'  },
          { key: 'name',  label: 'Nombre', icon: 'person' },
          { key: 'email', label: 'Email',  icon: 'email'  },
        ],
      });
    }

    return sections;
  }

  // ─── SUBMIT / CANCEL ──────────────────────────────────────────────────────────

  handleFormSubmit(form: any): void {
    const { documentType, documentNumber, ...rest } = form;
    const data = { ...rest, document: joinDocument(documentType, documentNumber) };
    const mode = this.formConfig()?.mode;

    if (mode === 1) {
      this.patientService.create(data).subscribe({
        next: () => {
          this.showToast('Paciente creado exitosamente', 'success');
          this.closePanel();
          this.loadPatients();
        },
        error: (err) => {
          const message = err.error?.message || 'Error al crear paciente';
          this.showToast(message, 'error');
          this.dynamicForm()?.showError(message);
        },
      });
    } else if (mode === 2) {
      // Sin selector (doctor) el userId no viaja en el formulario: se reenvía el que ya tenía.
      const payload = this.canPickUser() ? data : { ...data, userId: this.formConfig()?.model?.['userId'] };
      this.patientService.update(Number(data.id), payload).subscribe({
        next: () => {
          this.showToast('Paciente actualizado exitosamente', 'success');
          this.closePanel();
          this.loadPatients();
        },
        error: (err) => {
          const message = err.error?.message || 'Error al actualizar paciente';
          this.showToast(message, 'error');
          this.dynamicForm()?.showError(message);
        },
      });
    }
  }

  handleFormCancel(): void {
    this.closePanel();
  }

  // ─── DELETE ───────────────────────────────────────────────────────────────────

  openDeleteConfirm(patientId: number, document: string): void {
    this.deleteTargetId.set(patientId);
    this.deleteConfirmMessage.set(`¿Está seguro que desea eliminar al paciente con ID "${document}"?`);
    this.showDeleteConfirm.set(true);
  }

  cancelDelete(): void {
    this.showDeleteConfirm.set(false);
    this.deleteTargetId.set(null);
    this.deleteConfirmMessage.set('');
  }

  confirmDelete(): void {
    const id = this.deleteTargetId();
    if (id === null) return;
    this.showDeleteConfirm.set(false);
    this.patientService.delete(id).subscribe({
      next: () => {
        this.showToast('Paciente eliminado exitosamente', 'success');
        this.deleteTargetId.set(null);
        this.loadPatients();
      },
      error: () => {
        this.showToast('Error al eliminar paciente', 'error');
        this.deleteTargetId.set(null);
      },
    });
  }

  // ─── TOAST ────────────────────────────────────────────────────────────────────

  private showToast(message: string, type: 'success' | 'error'): void {
    this.toast.set({ message, type });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3000);
  }
}
