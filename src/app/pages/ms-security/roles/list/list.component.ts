import { Component, OnInit, signal, ChangeDetectorRef, inject, viewChild } from '@angular/core';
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
import { Role } from '@app/models/Role';
import { RoleService } from '@app/services/ms-security/role-service';
import { BottomSheetComponent } from '@app/components/bottom-sheet/bottom-sheet.component';

/** Roles del sistema (ADR-010 §4): el servidor no deja borrarlos ni renombrarlos (409). */
const SYSTEM_ROLES = ['patient', 'doctor', 'admin', 'security-admin', 'catalog-admin'];
const isSystemRole = (role: Role | null | undefined) => !!role?.name && SYSTEM_ROLES.includes(role.name);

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

  private initialPath = '/roles';
  private cdr = inject(ChangeDetectorRef);
  private toastTimer: any;

  // ─── TABLE STATE ─────────────────────────────────────────────────────────────
  roles   = signal<Role[]>([]);
  loading = signal(true);

  // ─── PANEL STATE ─────────────────────────────────────────────────────────────
  panelOpen     = signal(false);
  panelLoading  = signal(false);
  isViewMode    = signal(false);
  formConfig    = signal<DynamicFormConfig | null>(null);
  detailConfig  = signal<EntityDetailConfig | null>(null);
  currentRoleId = signal<string | null>(null);
  toast         = signal<Toast | null>(null);

  // ─── CONFIRM DELETE ───────────────────────────────────────────────────────────
  showDeleteConfirm    = signal(false);
  deleteTargetId       = signal<string | null>(null);
  deleteConfirmMessage = signal('');

  // ─── TABLE CONFIG ─────────────────────────────────────────────────────────────
  columns: TableColumn[] = [
    { key: 'id',          label: 'ID'          },
    { key: 'name',        label: 'Nombre'      },
    { key: 'description', label: 'Descripción' },
  ];

  actionButtons: TableAction[] = [
    { action: 'view',              icon: 'visibility', class: 'btn-view'               },
    { action: 'edit',              icon: 'edit',       class: 'btn-edit'               },
    { action: 'delete',            icon: 'delete',     class: 'btn-delete', hidden: isSystemRole },
    { action: 'managePermissions', icon: 'security',   class: 'btn-manage-permissions' },
  ];

  constructor(
    private router: Router,
    private roleService: RoleService,
  ) {}

  ngOnInit(): void {
    this.loadRoles();
  }

  // ─── CARGA DE TABLA ───────────────────────────────────────────────────────────

  loadRoles(): void {
    this.loading.set(true);
    this.roleService.getRoles().subscribe({
      next: (response) => {
        this.roles.set(response.data ?? []);
        this.loading.set(false);
      },
      error: (error) => {
        console.error('Error al cargar roles:', error);
        this.loading.set(false);
      },
    });
  }

  // ─── ACCIONES DE TABLA ────────────────────────────────────────────────────────

  handleAction(event: any): void {
    const { action, row } = event;
    switch (action) {
      case 'view':              this.openView(row.id); break;
      case 'edit':              this.openEdit(row.id); break;
      case 'delete':            this.openDeleteConfirm(row.id); break;
      case 'managePermissions': this.router.navigate([`${this.initialPath}/role-permissions/${row.id}`]); break;
    }
  }

  // ─── APERTURA DEL PANEL ───────────────────────────────────────────────────────

  openCreate(): void {
    this.panelOpen.set(true);
    this.isViewMode.set(false);
    this.buildConfig(1, null);
  }

  openView(roleId: string): void {
    this.panelLoading.set(true);
    this.panelOpen.set(true);
    this.isViewMode.set(true);
    this.currentRoleId.set(roleId);

    this.roleService.getRoleById(roleId).subscribe({
      next: (response) => {
        const role = response.data ?? null;
        if (!role) { this.closePanel(); return; }

        this.detailConfig.set({
          title:    'Detalle del Rol',
          subtitle: role.name,
          icon:     'security',
          data:     role,
          fields: [
            { key: 'id',          label: 'ID',          icon: 'tag'         },
            { key: 'name',        label: 'Nombre',      icon: 'badge'       },
            { key: 'description', label: 'Descripción', icon: 'description' },
          ],
          primaryActionLabel: 'Editar',
          primaryActionIcon:  'edit',
          sections: this.buildDetailSections(role),
        });

        this.panelLoading.set(false);
        this.cdr.detectChanges();
      },
      error: () => {
        this.showToast('Error al cargar el rol', 'error');
        this.closePanel();
      },
    });
  }

  openEdit(roleId: string): void {
    this.panelLoading.set(true);
    this.panelOpen.set(true);
    this.isViewMode.set(false);

    this.roleService.getRoleById(roleId).subscribe({
      next: (response) => {
        this.buildConfig(2, response.data ?? null);
        this.panelLoading.set(false);
        this.cdr.detectChanges();
      },
      error: () => {
        this.showToast('Error al cargar el rol', 'error');
        this.closePanel();
      },
    });
  }

  closePanel(): void {
    this.panelOpen.set(false);
    this.isViewMode.set(false);
    this.formConfig.set(null);
    this.detailConfig.set(null);
    this.currentRoleId.set(null);
    this.panelLoading.set(false);
  }

  // ─── FORM BUILDER ─────────────────────────────────────────────────────────────

  buildConfig(mode: 1 | 2, model: Role | null): void {
    this.formConfig.set({
      mode,
      model,
      fields: [
        {
          name:   'id',
          label:  'ID',
          type:   'text',
          hidden: mode === 1,
        },
        {
          name:        'name',
          label:       'Nombre del rol',
          type:        'text',
          placeholder: 'Ej: medico-jefe, auditor...',
          // Mismo formato que el servidor (ADR-010 §2): minúsculas, sin tildes ni espacios, guiones entre palabras
          validators:  [Validators.required, Validators.minLength(2), Validators.maxLength(50), Validators.pattern('^[a-z0-9]+(-[a-z0-9]+)*$')],
          patternMessage: 'Solo minúsculas sin tildes ni espacios, con guiones entre palabras (ej.: medico-jefe)',
          // Un rol del sistema no se renombra: solo cambia la descripción
          disabled:    mode === 2 && isSystemRole(model),
        },
        {
          name:        'description',
          label:       'Descripción',
          type:        'textarea',
          placeholder: 'Describe las responsabilidades de este rol',
          validators:  [Validators.required, Validators.maxLength(200)],
        },
      ],
    });
  }

  private buildDetailSections(role: Role): DetailSectionConfig[] {
    return [];
  }

  // ─── SUBMIT / CANCEL ──────────────────────────────────────────────────────────

  handleFormSubmit(data: any): void {
    const mode = this.formConfig()?.mode;

    if (mode === 1) {
      this.roleService.createRole(data).subscribe({
        next: (response) => {
          this.showToast(response.message || 'Rol creado exitosamente', 'success');
          this.closePanel();
          this.loadRoles();
        },
        error: (err) => {
          const message = err.error?.message || 'Error al crear rol';
          this.showToast(message, 'error');
          this.dynamicForm()?.showError(message);
        },
      });
    } else if (mode === 2) {
      this.roleService.updateRole(data.id, data).subscribe({
        next: (response) => {
          this.showToast(response.message || 'Rol actualizado exitosamente', 'success');
          this.closePanel();
          this.loadRoles();
        },
        error: (err) => {
          const message = err.error?.message || 'Error al actualizar rol';
          this.showToast(message, 'error');
          this.dynamicForm()?.showError(message);
        },
      });
    }
  }

  handleFormCancel(): void {
    this.closePanel();
  }

  // ─── OTRAS ACCIONES ───────────────────────────────────────────────────────────

  openDeleteConfirm(id: string): void {
    this.deleteTargetId.set(id);
    this.deleteConfirmMessage.set(`¿Está seguro que desea eliminar el rol con ID "${id}"?`);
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
    this.roleService.deleteRole(id).subscribe({
      next: () => {
        this.showToast('Rol eliminado exitosamente', 'success');
        this.deleteTargetId.set(null);
        this.loadRoles();
      },
      error: (err) => {
        this.showToast(err.error?.message || 'Error al eliminar rol', 'error');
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