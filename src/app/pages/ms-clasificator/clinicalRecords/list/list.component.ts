import { Component, signal, computed, ChangeDetectorRef, inject, OnInit, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { DynamicTableComponent, TableAction, TableColumn } from '@app/components/dynamic-table/dynamic-table.component';
import { DynamicFormComponent, DynamicFormConfig } from '@app/components/dynamic-form/dynamic-form.component';
import { EntityDetailComponent, EntityDetailConfig, DetailSectionConfig } from '@app/components/entity-detail/entity-detail.component';
import { ConfirmDeleteComponent } from '@app/components/confirm-delete/confirm-delete.component';
import { ClinicalRecordService } from '@app/services/ms-clasificator/clinical-record.service';
import { PatientService } from '@app/services/ms-clasificator/patient.service';
import { ClinicalRecord, ClinicalRecordExtended } from '@models/ms-clasificator/ClinicalRecord/ClinicalRecord';
import { PatientExtended } from '@models/ms-clasificator/Patient/Patient';
import { extractContent, extractPaginationMeta } from '@app/models/ms-clasificator/Pagination';
import { BottomSheetComponent } from '@app/components/bottom-sheet/bottom-sheet.component';
import { PermissionCheckService, PermissionRequirement } from '@app/services/ms-security/permission-check.service';
import { SecurityService } from '@app/services/ms-security/security';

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

  // ── Estado de la página ──────────────────────────────────────
  readonly PAGE_SIZE = 10;
  patient       = signal<PatientExtended | null>(null);
  records       = signal<ClinicalRecord[]>([]);
  currentPage   = signal(0);
  totalPages    = signal(1);
  totalElements = signal(0);
  loading       = signal(true);
  loadError     = signal(false);

  // ── Panel lateral ────────────────────────────────────────────
  panelOpen       = signal(false);
  panelLoading    = signal(false);
  isViewMode      = signal(false);
  formConfig      = signal<DynamicFormConfig | null>(null);
  detailConfig    = signal<EntityDetailConfig | null>(null);
  currentRecordId = signal<number | null>(null);
  toast           = signal<Toast | null>(null);

  // ─── CONFIRM DELETE ───────────────────────────────────────────────────────────
  showDeleteConfirm    = signal(false);
  deleteTargetId       = signal<number | null>(null);
  deleteConfirmMessage = signal('');

  private cdr        = inject(ChangeDetectorRef);
  private toastTimer: any;

  columns: TableColumn[] = [
    { key: 'id',             label: 'ID'                 },
    { key: 'chiefComplaint', label: 'Motivo de consulta' },
    { key: 'visitDate',      label: 'Fecha de visita'    },
  ];

  // ── Permisos (mismo criterio que el menú lateral, DD-007) ──────
  // El paciente ve sus visitas pero no las crea, edita ni borra; el backend igual respondería 403.
  // La pregunta lleva la URL real (ADR-013). Editar y borrar se preguntan con el id de la primera
  // historia cargada: el permiso compara la forma de la ruta, así que vale para todas las filas.
  private static readonly CREATE: PermissionRequirement = { url: '/api/clinical-records', method: 'POST' };

  private permissions = inject(PermissionCheckService);
  private security    = inject(SecurityService);
  private allowed     = toSignal(
    this.permissions.can(ListComponent.CREATE, this.security.activeToken),
    { initialValue: false },
  );

  canCreate = computed(() => this.allowed() === true);

  // Volver a la lista de pacientes solo tiene sentido para quien puede verla (la misma pregunta
  // que el menú lateral). Para el paciente "Mis visitas médicas" es su página raíz: sin flecha.
  private static readonly LIST_PATIENTS: PermissionRequirement = { url: '/api/patients', method: 'GET' };
  canListPatients = toSignal(
    this.permissions.can(ListComponent.LIST_PATIENTS, this.security.activeToken),
    { initialValue: false },
  );
  canEdit   = signal(false);
  canDelete = signal(false);
  private rowPermissionsFor: number | null = null;

  actionButtons = computed<TableAction[]>(() => [
    { action: 'view', icon: 'visibility', class: 'btn-view' },
    ...(this.canEdit()   ? [{ action: 'edit',   icon: 'edit',   class: 'btn-edit'   }] : []),
    ...(this.canDelete() ? [{ action: 'delete', icon: 'delete', class: 'btn-delete' }] : []),
  ]);

  // ── Computeds ────────────────────────────────────────────────
  patientName = computed(() => this.patient()?.userInfo?.name ?? '—');

  patientInitials = computed(() => {
    const name = this.patient()?.userInfo?.name ?? '';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?';
  });

  patientAge = computed(() => {
    const dob = this.patient()?.dob;
    if (!dob) return '—';
    const [y, m, d] = String(dob).split('T')[0].split('-');
    return `${d}/${m}/${y}`;
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private clinicalRecordService: ClinicalRecordService,
    private patientService: PatientService,
  ) {}

  ngOnInit(): void {
    const document = this.route.snapshot.paramMap.get('document');
    if (!document) {
      this.loadError.set(true);
      this.loading.set(false);
      return;
    }
    this.loadByDocument(document);
  }

  // ── Carga ────────────────────────────────────────────────────
  private loadByDocument(document: string): void {
    this.loading.set(true);
    this.loadError.set(false);

    this.patientService.findByDocument(document).subscribe({
      next: (response) => {
        const patient = response.data ?? null;
        this.patient.set(patient);

        if (!patient?.id) {
          this.loading.set(false);
          return;
        }

        this.loadRecords(patient.id, 0);
      },
      error: (err) => {
        console.error('[ClinicalRecords] Paciente no encontrado:', err);
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  private formatRecords(records: ClinicalRecord[]): ClinicalRecord[] {
    return records.map(r => ({
      ...r,
      visitDate: r.visitDate
        ? (() => {
            const [datePart, timePart = ''] = String(r.visitDate).split('T');
            const [y, m, d] = datePart.split('-');
            const [hh = '00', mm = '00'] = timePart.split(':');
            return `${d}/${m}/${y} ${hh}:${mm}` as any;
          })()
        : '—',
    }));
  }

  private loadRecords(patientId: number, page: number): void {
    this.clinicalRecordService.findByPatientId(patientId, { page, size: this.PAGE_SIZE }).subscribe({
      next: (res) => {
        this.records.set(this.formatRecords(extractContent(res.data)));
        this.loadRowPermissions(this.records()[0]?.id);
        const meta = extractPaginationMeta(res.data);
        this.totalPages.set(meta.totalPages);
        this.totalElements.set(meta.totalElements);
        this.currentPage.set(page);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('[ClinicalRecords] Error al cargar registros:', err);
        this.loading.set(false);
      },
    });
  }

  /** Pregunta PUT y DELETE con el id real de una historia (una vez; vale para todas las filas). */
  private loadRowPermissions(recordId: number | undefined): void {
    if (recordId == null || this.rowPermissionsFor !== null) return;
    this.rowPermissionsFor = recordId;
    const url = `/api/clinical-records/${recordId}`;
    this.permissions.canAll(
      [{ url, method: 'PUT' }, { url, method: 'DELETE' }],
      this.security.activeToken,
    ).subscribe((allowed) => {
      this.canEdit.set(allowed.get(`PUT ${url}`) === true);
      this.canDelete.set(allowed.get(`DELETE ${url}`) === true);
    });
  }

  private reloadRecords(): void {
    const id = this.patient()?.id;
    if (!id) return;
    this.loadRecords(id, this.currentPage());
  }

  onPageChange(apiPage: number): void {
    const id = this.patient()?.id;
    if (!id) return;
    this.loadRecords(id, apiPage);
  }

  // ── Acciones de tabla ────────────────────────────────────────
  handleAction(event: { action: string; row: ClinicalRecord }): void {
    const { action, row } = event;
    switch (action) {
      case 'view':   this.openView(row.id!);  break;
      case 'edit':   if (this.canEdit())   this.openEdit(row.id!);  break;
      case 'delete': if (this.canDelete()) this.openDeleteConfirm(row.id!); break;
    }
  }

  // ── Panel ────────────────────────────────────────────────────
  openCreate(): void {
    this.isViewMode.set(false);
    this.buildFormConfig(1, null);
    this.panelOpen.set(true);
  }

  openView(id: number): void {
    this.panelLoading.set(true);
    this.panelOpen.set(true);
    this.isViewMode.set(true);
    this.currentRecordId.set(id);

    this.clinicalRecordService.findById(id).subscribe({
      next: (res) => {
        const record = res.data ?? null;
        if (!record) { this.closePanel(); return; }

        this.detailConfig.set({
          title:              'Detalle del Registro Clínico',
          subtitle:           `Registro # ${record.id}`,
          icon:               'assignment',
          data:               record,
          fields: [
            { key: 'id',             label: 'ID',               icon: 'tag'             },
            { key: 'chiefComplaint', label: 'Motivo de consulta', icon: 'notes'          },
            { key: 'visitDate',      label: 'Fecha de visita',  icon: 'event_available'  },
          ],
          primaryActionLabel: this.canEdit() ? 'Editar' : undefined,
          primaryActionIcon:  'edit',
          sections:           this.buildDetailSections(record),
        });

        this.panelLoading.set(false);
        this.cdr.detectChanges();
      },
      error: () => {
        this.showToast('Error al cargar el registro clínico', 'error');
        this.closePanel();
      },
    });
  }

  openEdit(id: number): void {
    this.panelLoading.set(true);
    this.panelOpen.set(true);
    this.isViewMode.set(false);

    this.clinicalRecordService.findById(id).subscribe({
      next: (res) => {
        this.buildFormConfig(2, res.data ?? null);
        this.panelLoading.set(false);
        this.cdr.detectChanges();
      },
      error: () => {
        this.showToast('Error al cargar el registro clínico', 'error');
        this.closePanel();
      },
    });
  }

  closePanel(): void {
    this.panelOpen.set(false);
    this.isViewMode.set(false);
    this.formConfig.set(null);
    this.detailConfig.set(null);
    this.currentRecordId.set(null);
    this.panelLoading.set(false);
  }

  // ── Formulario ───────────────────────────────────────────────
  buildFormConfig(mode: 1 | 2, model: ClinicalRecord | null): void {
    const patient   = this.patient();
    const patientId = patient?.id ?? null;

    const patientOption = patient
      ? [{ value: patientId, label: patient.userInfo?.name ?? `Paciente #${patientId}` }]
      : [];

    this.formConfig.set({
      mode,
      model: model ? { ...model, patientId } : { patientId },
      fields: [
        {
          name:   'id',
          label:  'ID',
          type:   'text',
          hidden: mode === 1,
        },
        {
          name:       'chiefComplaint',
          label:      'Motivo de consulta',
          type:       'textarea',
          validators: [Validators.required],
        },
        {
          name:       'visitDate',
          label:      'Fecha de visita',
          type:       'date',
          validators: [Validators.required],
        },
        {
          name:       'patientId',
          label:      'Paciente',
          type:       'select',
          options:    patientOption,
          disabled:   true,
          validators: [Validators.required],
        },
      ],
    });
  }

  private buildDetailSections(record: ClinicalRecordExtended): DetailSectionConfig[] {
    const patient = this.patient();
    if (!patient) return [];

    return [{
      title: 'Información del paciente',
      icon:  'person',
      data:  { ...patient.userInfo, document: patient.document, dob: patient.dob },
      fields: [
        { key: 'name',     label: 'Nombre',      icon: 'person' },
        { key: 'email',    label: 'Email',        icon: 'email'  },
        { key: 'document', label: 'Documento',    icon: 'badge'  },
        { key: 'dob',      label: 'Nacimiento',   icon: 'cake',  type: 'date' },
      ],
    }];
  }

  // ── Submit / Cancel ──────────────────────────────────────────
  handleFormSubmit(data: any): void {
    const config    = this.formConfig();
    const patientId = this.patient()?.id;
    if (!config || !patientId) return;

    const payload = { ...data, patientId };

    if (config.mode === 1) {
      this.clinicalRecordService.create(payload).subscribe({
        next: (res) => {
          this.showToast(res.message || 'Registro creado exitosamente', 'success');
          this.closePanel();
          this.reloadRecords();
        },
        error: (err) => {
          const message = err.error?.message || 'Error al crear el registro clínico';
          this.showToast(message, 'error');
          this.dynamicForm()?.showError(message);
        },
      });
    } else if (config.mode === 2) {
      this.clinicalRecordService.update(data.id, payload).subscribe({
        next: (res) => {
          this.showToast(res.message || 'Registro actualizado exitosamente', 'success');
          this.closePanel();
          this.reloadRecords();
        },
        error: (err) => {
          const message = err.error?.message || 'Error al actualizar el registro clínico';
          this.showToast(message, 'error');
          this.dynamicForm()?.showError(message);
        },
      });
    }
  }

  handleFormCancel(): void {
    this.closePanel();
  }

  // ── Eliminar ─────────────────────────────────────────────────
  openDeleteConfirm(id: number): void {
    this.deleteTargetId.set(id);
    this.deleteConfirmMessage.set(`¿Está seguro que desea eliminar el registro clínico con ID "${id}"?`);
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
    this.clinicalRecordService.delete(id).subscribe({
      next: () => {
        this.showToast('Registro eliminado exitosamente', 'success');
        this.deleteTargetId.set(null);
        this.reloadRecords();
      },
      error: () => {
        this.showToast('Error al eliminar el registro clínico', 'error');
        this.deleteTargetId.set(null);
      },
    });
  }

  // ── Navegación ───────────────────────────────────────────────
  goBack(): void {
    this.router.navigate([this.canListPatients() ? '/patients/list' : '/dashboard']);
  }

  goToRecord(): void {
    const id        = this.currentRecordId();
    const patientId = this.patient()?.id;
    if (id != null && patientId != null)
      this.router.navigate(['/clinical-records', id, 'info', patientId]);
  }

  // ── Toast ─────────────────────────────────────────────────────
  private showToast(message: string, type: 'success' | 'error'): void {
    this.toast.set({ message, type });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3000);
  }
}