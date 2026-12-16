import {
  Component, OnInit, signal, inject, ChangeDetectorRef, computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { forkJoin, switchMap, of } from 'rxjs';

import { DatasetService } from '@app/services/ms-clasificator/dataset.service';
import { DatasetCategoryService } from '@app/services/ms-clasificator/dataset-category.service';
import { DiagnosticCategoryDatasetService } from '@app/services/ms-clasificator/diagnostic-category-dataset.service';
import { MedicalDiagnosticService } from '@app/services/ms-clasificator/medical-diagnostic.service';
import { MedicalImageTypeService } from '@app/services/ms-clasificator/medical-image-type.service';

import { DatasetExtended } from '@app/models/ms-clasificator/Dataset/Dataset';
import { extractContent, extractPaginationMeta } from '@app/models/ms-clasificator/Pagination';
import { DatasetCategory } from '@app/models/ms-clasificator/DatasetCategory/DatasetCategory';
import { DaignosticCategoryDataset } from '@app/models/ms-clasificator/DiagnosticCategoryDataset/DiagnosticCategoryDataset';
import { MedicalDiagnostic, MedicalDiagnosticExtended } from '@app/models/ms-clasificator/MedicalDiagnostic/MedicalDiagnostic';
import { MedicalImageType } from '@app/models/ms-clasificator/MedicalImageType/MedicalImageType';

import { DynamicTableComponent, TableAction, TableColumn } from '@app/components/dynamic-table/dynamic-table.component';
import { ConfirmDeleteComponent } from '@app/components/confirm-delete/confirm-delete.component';
import { apiErrorMessage } from '@app/models/ms-clasificator/ApiResponse';
import { activeBadge, isRetired, RETIRE_SUBMESSAGE } from '@app/models/ms-clasificator/SoftDelete';
import { BottomSheetComponent } from '@app/components/bottom-sheet/bottom-sheet.component';

interface Toast { message: string; type: 'success' | 'error'; }

export interface CategoryView {
  category:        DatasetCategory;
  diagnostics:     DaignosticCategoryDataset[];
  searchValue:     string;
  showDropdown:    boolean;
  filteredOptions: MedicalDiagnostic[];
}

const COLORS = [
  '#6366f1', '#10b981', '#f59e0b', '#ef4444',
  '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6',
];

import { DiagnosticPickerComponent } from '@app/components/diagnostic-picker/diagnostic-picker.component';

@Component({
  selector: 'app-dataset-list',
  standalone: true,
  imports: [
    BottomSheetComponent,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MatDividerModule,
    DynamicTableComponent,
    ConfirmDeleteComponent,
    DiagnosticPickerComponent,
  ],
  templateUrl: './list.component.html',
  styleUrl:    './list.component.scss',
})
export class DatasetListComponent implements OnInit {

  private cdr        = inject(ChangeDetectorRef);
  private router     = inject(Router);
  private toastTimer: any;

  // ─── DATA ────────────────────────────────────────────────────────────────────
  readonly PAGE_SIZE = 10;
  datasets      = signal<DatasetExtended[]>([]);
  currentPage   = signal(0);
  totalPages    = signal(1);
  totalElements = signal(0);
  loading       = signal(true);

  // ─── PANEL INFERIOR ──────────────────────────────────────────────────────────
  panelOpen      = signal(false);
  panelLoading   = signal(false);
  viewDataset    = signal<DatasetExtended | null>(null);
  viewCategories = signal<CategoryView[]>([]);
  currentId      = signal<number | null>(null);
  toast          = signal<Toast | null>(null);
  /** Aviso dentro de la hoja del detalle: la hoja tapa el de la página (`toast`). */
  sheetAlert     = signal<Toast | null>(null);
  private sheetAlertTimer: any;
  /** Nombre de la categoría que se está creando; null = tarjeta cerrada. */
  newCategoryName = signal<string | null>(null);
  savingCategory  = signal(false);
  /** Categorías sin sub-diagnósticos: como en el paso 2 de crear, cada una necesita al menos uno. */
  emptyCategories = computed(() => this.viewCategories().filter(cv => cv.diagnostics.length === 0));
  /** Se pidió cerrar la hoja editando con categorías vacías: se pregunta antes. */
  confirmingClose = signal(false);

  // ─── CONFIRM DELETE ───────────────────────────────────────────────────────────
  showDeleteConfirm    = signal(false);
  deleteTargetId       = signal<number | null>(null);
  deleteConfirmMessage = signal('');
  readonly retireSubMessage = RETIRE_SUBMESSAGE;

  // ─── MODO EDITAR INFO GENERAL ────────────────────────────────────────────────
  editingGeneral  = signal(false);
  editName        = signal('');
  editDiagnostic  = signal<MedicalDiagnosticExtended | null>(null);
  editImageType   = signal<MedicalImageType | null>(null);
  allImageTypes   = signal<MedicalImageType[]>([]);
  savingGeneral   = signal(false);
  loadingCatalogs = signal(false);


  // ─── MODO EDITAR CATEGORÍAS ───────────────────────────────────────────────────
  editingCategories = signal(false);
  subDiagnostics    = signal<MedicalDiagnostic[]>([]);
  loadingSubs       = signal(false);

  // ─── TABLE ───────────────────────────────────────────────────────────────────
  columns: TableColumn[] = [
    { key: 'id',              label: 'ID'              },
    { key: 'name',            label: 'Nombre'          },
    { key: 'diagnosticCode',  label: 'Código CIE-10'   },
    { key: 'diagnosticName',  label: 'Diagnóstico'     },
    { key: 'imageTypeName',   label: 'Tipo de imagen'  },
  ];

  actionButtons: TableAction[] = [
    { action: 'view',   icon: 'visibility', class: 'btn-view'   },
    { action: 'delete', icon: 'delete',     class: 'btn-delete' },
  ];

  constructor(
    private datasetService:    DatasetService,
    private categoryService:   DatasetCategoryService,
    private diagCatService:    DiagnosticCategoryDatasetService,
    private medDiagService:    MedicalDiagnosticService,
    private imageTypeService:  MedicalImageTypeService,
  ) {}

  ngOnInit(): void { this.loadDatasets(); }

  onPageChange(apiPage: number): void {
    this.loadDatasets(apiPage);
  }

  // ─── CARGA TABLA ─────────────────────────────────────────────────────────────

  loadDatasets(page = this.currentPage()): void {
    this.loading.set(true);
    this.datasetService.findAll({ page, size: this.PAGE_SIZE }).subscribe({
      next: (res) => {
        const meta = extractPaginationMeta(res.data);
        this.totalPages.set(meta.totalPages);
        this.totalElements.set(meta.totalElements);
        this.currentPage.set(page);
        const flat = extractContent(res.data).map(d => ({
          ...d,
          diagnosticCode: (d as any).medicalDiagnostic?.diagnosticCode ?? '—',
          diagnosticName: (d as any).medicalDiagnostic?.diagnosticName ?? '—',
          imageTypeName:  (d as any).medicalImageType?.name             ?? '—',
        }));
        this.datasets.set(flat as unknown as DatasetExtended[]);
        this.loading.set(false);
      },
      error: () => {
        this.showToast('Error al cargar los datasets', 'error');
        this.loading.set(false);
      },
    });
  }

  // ─── ACCIONES TABLA ──────────────────────────────────────────────────────────

  handleAction(event: { action: string; row: any }): void {
    if (event.action === 'view')   this.openView(event.row.id);
    if (event.action === 'delete') this.openDeleteConfirm(event.row.id);
  }

  openCreate(): void { this.router.navigate(['/datasets/create']); }

  // ─── ABRIR / CERRAR PANEL ────────────────────────────────────────────────────

  openView(id: number): void {
    this.panelLoading.set(true);
    this.panelOpen.set(true);
    this.currentId.set(id);
    this.viewDataset.set(null);
    this.viewCategories.set([]);
    this.editingGeneral.set(false);
    this.editingCategories.set(false);

    const fromTable = this.datasets().find(d => d.id === id);

    this.datasetService.findById(id).pipe(
      switchMap(res => {
        const merged = { ...res.data!, name: res.data!.name || fromTable?.name || '' };
        this.viewDataset.set(merged);
        return this.categoryService.findByDatasetId(id);
      }),
      switchMap(catRes => {
        const cats = catRes.data ?? [];
        if (cats.length === 0) return of([] as CategoryView[]);
        return forkJoin(
          cats.map(cat => this.diagCatService.findByDatasetCategoryId(cat.id!))
        ).pipe(
          switchMap(diagResults => {
            const views: CategoryView[] = cats.map((cat, i) => ({
              category:        cat,
              diagnostics:     diagResults[i].data ?? [],
              searchValue:     '',
              showDropdown:    false,
              filteredOptions: [],
            }));
            return of(views);
          })
        );
      }),
    ).subscribe({
      next: (views) => {
        this.viewCategories.set(views);
        this.panelLoading.set(false);
        this.cdr.detectChanges();
      },
      error: () => {
        this.showToast('Error al cargar el detalle del dataset', 'error');
        this.closePanel();
      },
    });
  }

  closePanel(): void {
    this.panelOpen.set(false);
    this.panelLoading.set(false);
    this.viewDataset.set(null);
    this.viewCategories.set([]);
    this.currentId.set(null);
    this.editingGeneral.set(false);
    this.editingCategories.set(false);
    this.newCategoryName.set(null);
    this.confirmingClose.set(false);
    this.dismissSheetAlert();
  }

  openDeleteConfirm(id: number): void {
    this.deleteTargetId.set(id);
    this.deleteConfirmMessage.set(`¿Está seguro que desea retirar el dataset con ID "${id}"? También se retiran sus categorías.`);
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
    this.datasetService.delete(id).subscribe({
      next: (r) => {
        this.showToast(r.message || 'Dataset retirado', 'success');
        this.deleteTargetId.set(null);
        if (this.currentId() === id) this.closePanel();
        this.loadDatasets();
      },
      error: (err) => {
        this.showToast(apiErrorMessage(err, 'Error al retirar el dataset'), 'error');
        this.deleteTargetId.set(null);
      },
    });
  }

  // ─── EDITAR INFO GENERAL ─────────────────────────────────────────────────────

  startEditGeneral(): void {
    const d = this.viewDataset();
    if (!d) return;
    this.editName.set(d.name);
    this.editDiagnostic.set(d.medicalDiagnostic as MedicalDiagnosticExtended);
    this.editImageType.set(d.medicalImageType ?? null);
    this.editingCategories.set(false);

    // Los diagnósticos se buscan en el servidor desde app-diagnostic-picker (hay más de 100)
    if (this.allImageTypes().length === 0) {
      this.loadingCatalogs.set(true);
      this.imageTypeService.findAll({ size: 100 }).subscribe({
        next: (imageTypesRes) => {
          this.allImageTypes.set(extractContent(imageTypesRes.data));
          this.loadingCatalogs.set(false);
        },
        error: () => {
          this.showSheetAlert('Error al cargar catálogos', 'error');
          this.loadingCatalogs.set(false);
        },
      });
    }

    this.editingGeneral.set(true);
  }

  cancelEditGeneral(): void {
    this.editingGeneral.set(false);
  }

  saveGeneral(): void {
    const d         = this.viewDataset();
    const diag      = this.editDiagnostic();
    const imageType = this.editImageType();
    if (!d || !diag || !imageType) return;

    this.savingGeneral.set(true);
    const id = d.id!;

    this.datasetService.update(id, {
      medicalDiagnosticId: diag.id,
      medicalImageTypeId:  imageType.id,
    } as any).subscribe({
      next: () => {
        this.savingGeneral.set(false);
        this.showSheetAlert('Dataset actualizado', 'success');
        this.openView(id);
        this.loadDatasets();
      },
      error: (err) => {
        this.savingGeneral.set(false);
        this.showSheetAlert(apiErrorMessage(err, 'Error al actualizar el dataset'), 'error');
      },
    });
  }

  // ─── EDITAR CATEGORÍAS ────────────────────────────────────────────────────────

  startEditCategories(): void {
    const d = this.viewDataset();
    if (!d) return;
    this.editingGeneral.set(false);

    if (this.subDiagnostics().length === 0) {
      this.loadingSubs.set(true);
      this.medDiagService.findByParentId(d.medicalDiagnostic.id!).subscribe({
        next: (res) => {
          this.subDiagnostics.set(res.data ?? []);
          this.loadingSubs.set(false);
          this.refreshCategoryOptions();
        },
        error: () => {
          this.showSheetAlert('Error al cargar sub-diagnósticos', 'error');
          this.loadingSubs.set(false);
        },
      });
    } else {
      this.refreshCategoryOptions();
    }

    this.editingCategories.set(true);
  }

  private refreshCategoryOptions(): void {
    this.viewCategories.update(cats => cats.map(cv => ({
      ...cv,
      searchValue:     '',
      showDropdown:    false,
      filteredOptions: this.getAvailableSubDiags(cv),
    })));
  }

  /** Cierra la hoja; editando categorías con alguna vacía, primero pregunta. */
  requestClosePanel(): void {
    if (this.editingCategories() && this.emptyCategories().length > 0 && !this.confirmingClose()) {
      this.confirmingClose.set(true);
      return;
    }
    this.closePanel();
  }

  cancelEditCategories(): void {
    const empty = this.emptyCategories();
    if (empty.length > 0) {
      const names = empty.map(cv => `"${cv.category.name || 'Categoría ' + cv.category.numValue}"`).join(', ');
      this.showSheetAlert(
        empty.length === 1
          ? `La categoría ${names} no tiene sub-diagnósticos: agrégale al menos uno o retírala.`
          : `Las categorías ${names} no tienen sub-diagnósticos: agrégales al menos uno o retíralas.`,
        'error');
      document.getElementById(`cat-card-${empty[0].category.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    this.editingCategories.set(false);
    this.newCategoryName.set(null);
    this.viewCategories.update(cats => cats.map(cv => ({
      ...cv, searchValue: '', showDropdown: false, filteredOptions: [],
    })));
  }

  removeDiagFromCategory(catIdx: number, assocId: number): void {
    this.diagCatService.delete(assocId).subscribe({
      next: () => {
        this.viewCategories.update(cats => cats.map((cv, i) => {
          if (i !== catIdx) return cv;
          const diagnostics = cv.diagnostics.filter(d => d.id !== assocId);
          return { ...cv, diagnostics, filteredOptions: this.getAvailableSubDiagsFromList(diagnostics) };
        }));
      },
      error: (err) => this.showSheetAlert(apiErrorMessage(err, 'Error al retirar el diagnóstico de la categoría'), 'error'),
    });
  }

  deleteCategory(catIdx: number): void {
    const cv = this.viewCategories()[catIdx];
    if (!cv?.category.id) return;
    this.categoryService.delete(cv.category.id).subscribe({
      next: () => {
        this.viewCategories.update(cats => cats.filter((_, i) => i !== catIdx));
        this.showSheetAlert('Categoría retirada', 'success');
      },
      error: (err) => this.showSheetAlert(apiErrorMessage(err, 'Error al retirar la categoría'), 'error'),
    });
  }

  onCategorySearch(catIdx: number, value: string): void {
    const q = value.toLowerCase().trim();
    this.viewCategories.update(cats => cats.map((cv, i) => {
      if (i !== catIdx) return cv;
      const available = this.getAvailableSubDiagsFromList(cv.diagnostics);
      return {
        ...cv,
        searchValue:     value,
        showDropdown:    true,
        filteredOptions: !q ? available : available.filter(sd =>
          sd.diagnosticCode.toLowerCase().includes(q) || sd.diagnosticName.toLowerCase().includes(q)
        ),
      };
    }));
  }

  openCatDropdown(catIdx: number): void {
    this.viewCategories.update(cats => cats.map((cv, i) =>
      i !== catIdx ? cv : { ...cv, showDropdown: true, filteredOptions: this.getAvailableSubDiags(cv) }
    ));
  }

  closeCatDropdown(catIdx: number): void {
    setTimeout(() => {
      this.viewCategories.update(cats => cats.map((cv, i) =>
        i !== catIdx ? cv : { ...cv, showDropdown: false, searchValue: '' }
      ));
    }, 180);
  }

  addDiagToCategory(catIdx: number, diag: MedicalDiagnostic): void {
    const cv = this.viewCategories()[catIdx];
    this.diagCatService.create({
      datasetCategoryId:   cv.category.id,
      medicalDiagnosticId: diag.id,
    } as any).subscribe({
      next: (res) => {
        const newAssoc = res.data!;
        this.viewCategories.update(cats => cats.map((cv2, i) => {
          if (i !== catIdx) return cv2;
          const diagnostics = [...cv2.diagnostics, newAssoc];
          return {
            ...cv2,
            diagnostics,
            searchValue:     '',
            showDropdown:    false,
            filteredOptions: this.getAvailableSubDiagsFromList(diagnostics),
          };
        }));
      },
      error: (err) => this.showSheetAlert(apiErrorMessage(err, 'Error al agregar diagnóstico'), 'error'),
    });
  }

  /** Abre la tarjeta para nombrar la categoría nueva (el backend exige el nombre). */
  addCategory(): void {
    if (this.newCategoryName() === null) this.newCategoryName.set('');
  }

  cancelNewCategory(): void {
    this.newCategoryName.set(null);
  }

  /** Número que tendrá la categoría nueva: el siguiente al mayor. */
  nextCategoryNum(): number {
    const nums = this.viewCategories().map(cv => cv.category.numValue ?? 0);
    return nums.length === 0 ? 1 : Math.max(...nums) + 1;
  }

  saveNewCategory(): void {
    const datasetId = this.currentId();
    const name = (this.newCategoryName() ?? '').trim();
    if (!datasetId || !name || this.savingCategory()) return;

    this.savingCategory.set(true);
    this.categoryService.create({ name, numValue: this.nextCategoryNum(), datasetId }).subscribe({
      next: (res) => {
        this.savingCategory.set(false);
        const newCat = res.data;
        if (!res.success || !newCat) {
          this.showSheetAlert(apiErrorMessage(res, 'Error al agregar categoría'), 'error');
          return;
        }
        this.viewCategories.update(cats => [
          ...cats,
          {
            category:        { id: newCat.id, numValue: newCat.numValue, name: newCat.name ?? name },
            diagnostics:     [],
            searchValue:     '',
            showDropdown:    false,
            filteredOptions: this.subDiagnostics(),
          },
        ]);
        this.newCategoryName.set(null);
        this.showSheetAlert(res.message || 'Categoría agregada', 'success');
      },
      error: (err) => {
        this.savingCategory.set(false);
        this.showSheetAlert(apiErrorMessage(err, 'Error al agregar categoría'), 'error');
      },
    });
  }

  // ─── HELPERS ─────────────────────────────────────────────────────────────────

  getCategoryColor(index: number): string {
    return COLORS[index % COLORS.length];
  }

  totalCodes(): number {
    return this.viewCategories().reduce((sum, cv) => sum + cv.diagnostics.length, 0);
  }

  private getAvailableSubDiags(cv: CategoryView): MedicalDiagnostic[] {
    return this.getAvailableSubDiagsFromList(cv.diagnostics);
  }

  private getAvailableSubDiagsFromList(existing: DaignosticCategoryDataset[]): MedicalDiagnostic[] {
    const usedIds = new Set(existing.map(d => d.medicalDiagnostic.id));
    return this.subDiagnostics().filter(sd => !usedIds.has(sd.id));
  }

  // ─── TOAST ───────────────────────────────────────────────────────────────────

  /** Errores: quedan hasta cerrarlos o hasta la siguiente acción. Éxitos: 3 s. */
  private showSheetAlert(message: string, type: 'success' | 'error'): void {
    this.sheetAlert.set({ message, type });
    clearTimeout(this.sheetAlertTimer);
    if (type === 'success') this.sheetAlertTimer = setTimeout(() => this.sheetAlert.set(null), 3000);
  }

  dismissSheetAlert(): void {
    clearTimeout(this.sheetAlertTimer);
    this.sheetAlert.set(null);
  }

  private showToast(message: string, type: 'success' | 'error'): void {
    this.toast.set({ message, type });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3000);
  }
}
