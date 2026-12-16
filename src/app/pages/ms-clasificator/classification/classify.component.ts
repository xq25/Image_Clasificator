import {
  Component, OnInit, OnDestroy, signal, inject, computed,
  HostListener, ElementRef, ViewChild, effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, switchMap, of, Subscription, catchError } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';

import { DatasetService } from '@app/services/ms-clasificator/dataset.service';
import { DatasetCategoryService } from '@app/services/ms-clasificator/dataset-category.service';
import { DiagnosticCategoryDatasetService } from '@app/services/ms-clasificator/diagnostic-category-dataset.service';
import { InternalServicesService } from '@app/services/ms-clasificator/internal-services.service';
import { DoctorService } from '@app/services/ms-clasificator/doctor.service';
import { MedicalImageTypeService } from '@app/services/ms-clasificator/medical-image-type.service';
import { MedicalImageService } from '@app/services/ms-clasificator/medical-image.service';
import { ClassificationQueueStore } from '@app/services/ms-clasificator/classification-queue.store';
import { SecureImageService } from '@app/services/ms-clasificator/secure-image.service';
import { SecureImageDirective } from '@app/components/secure-image/secure-image.directive';
import { ImageDiagnosticService } from '@app/services/ms-clasificator/image-diagnostic.service';
import { ImageDoctorDiagnosticsService } from '@app/services/ms-clasificator/image-doctor-diagnostics.service';
import { SecurityService } from '@app/services/ms-security/security';
import { ApiResponse, apiErrorMessage } from '@app/models/ms-clasificator/ApiResponse';
import { DatasetExtended } from '@app/models/ms-clasificator/Dataset/Dataset';
import { MedicalDiagnostic } from '@app/models/ms-clasificator/MedicalDiagnostic/MedicalDiagnostic';
import { MedicalImgExtended } from '@app/models/ms-clasificator/MedicalImage/MedicalImg';

interface Toast { message: string; type: 'success' | 'error'; }

interface DetailPanel {
  classificationId: number;
  categoryName:     string;
  /** Definición de la categoría vigente al deslizar (`diagnostics` de la respuesta). */
  options:          MedicalDiagnostic[];
  /** medicalDiagnosticId → id del sub-diagnóstico creado (para poder quitarlo). */
  added:            Record<number, number>;
}

export interface ClassifyCategory {
  categoryId: number;
  numValue:   number;
  name:       string;
  codes:      MedicalDiagnostic[];
}

const CATEGORY_COLORS = [
  '#22c55e', '#8b5cf6', '#eab308', '#6b7280',
  '#ec4899', '#3b82f6', '#f97316', '#06b6d4', '#ef4444', '#84cc16',
];

const TINDER_POSITIONS: { label: string; icon: string; key: string }[] = [
  { label: 'Arriba',    icon: 'arrow_upward',   key: '↑' },
  { label: 'Izquierda', icon: 'arrow_back',     key: '←' },
  { label: 'Derecha',   icon: 'arrow_forward',  key: '→' },
  { label: 'Abajo',     icon: 'arrow_downward', key: '↓' },
];

const DRAG_THRESHOLD = 80;

const REFINE_KEY = 'medicalx.classify.refine';

/** Activada por defecto (comportamiento anterior); solo '0' la apaga. */
function readRefinePreference(): boolean {
  try { return localStorage.getItem(REFINE_KEY) !== '0'; } catch { return true; }
}

/** Minúsculas y sin tildes, para buscar "colera" y encontrar "Cólera". */
function normalizeSearch(text: string | null | undefined): string {
  return (text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

@Component({
  selector: 'app-classify',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    MatProgressSpinnerModule, MatSlideToggleModule, MatTooltipModule,
    SecureImageDirective,
  ],
  templateUrl: './classify.component.html',
  styleUrl: './classify.component.scss',
})
export class ClassifyComponent implements OnInit, OnDestroy {

  @ViewChild('imageCard') imageCardRef!: ElementRef<HTMLDivElement>;

  private route    = inject(ActivatedRoute);
  private router   = inject(Router);
  /** Contador de pendientes del menú lateral (DD-007). */
  private queue    = inject(ClassificationQueueStore);
  private imageTypeId = 0;
  /** Imágenes protegidas (ADR-014): se precarga la siguiente para que no haya espera al deslizar. */
  private secureImages = inject(SecureImageService);
  private readonly prefetchNext = effect(() => {
    const next = this.images()[this.currentIndex() + 1];
    this.secureImages.prefetch(next?.id);
  });
  private toastTimer: any;
  private routeSub!: Subscription;
  private doctorId = 0;

  // ─── DRAG STATE ──────────────────────────────────────────────────────────────
  private dragActive  = false;
  private dragStart   = { x: 0, y: 0 };
  dragOffset          = signal<{ x: number; y: number }>({ x: 0, y: 0 });
  dragDirection       = signal<number | null>(null); // index of highlighted slot

  // ─── STATE ───────────────────────────────────────────────────────────────────
  loading          = signal(true);   // carga inicial de datos
  classifying      = signal(false);  // petición de clasificación en vuelo
  dataset          = signal<DatasetExtended | null>(null);
  categories       = signal<ClassifyCategory[]>([]);
  images           = signal<MedicalImgExtended[]>([]);
  currentIndex     = signal(0);
  classifiedCount  = signal(0);
  showKeyboardHint = signal(false);
  toast            = signal<Toast | null>(null);
  /** Panel opcional de sub-diagnósticos tras deslizar; null = cerrado. */
  detail           = signal<DetailPanel | null>(null);
  savingDetail     = signal(false);
  /** Preferencia del doctor: tras clasificar, ¿abrir el panel para precisar sub-diagnósticos?
   *  Se guarda en el navegador para que se conserve entre cargas y sesiones. */
  refineEnabled    = signal(readRefinePreference());

  // ─── COMPUTED ────────────────────────────────────────────────────────────────
  readonly tinderMode = computed(() => this.categories().length <= 4);

  readonly tinderSlots = computed(() =>
    this.categories().map((cat, i) => ({
      cat,
      color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
      label: TINDER_POSITIONS[i]?.label ?? `Cat. ${cat.numValue}`,
      icon:  TINDER_POSITIONS[i]?.icon  ?? 'category',
      key:   TINDER_POSITIONS[i]?.key   ?? String(i + 1),
      num:   i + 1,
    }))
  );

  readonly buttonSlots = computed(() =>
    this.categories().map((cat, i) => ({
      cat,
      color:       CATEGORY_COLORS[i % CATEGORY_COLORS.length],
      displayName: this.getCategoryName(cat),
      codeCount:   cat.codes.length,
      num:         i + 1,
    }))
  );

  /** Búsqueda de categorías en el modo de botones (> 4). Solo filtra: nunca clasifica sola. */
  readonly categorySearch = signal('');

  /** Categorías visibles según la búsqueda; `num` sigue siendo el original (y su índice, num - 1). */
  readonly filteredButtonSlots = computed(() => {
    const q = normalizeSearch(this.categorySearch());
    if (!q) return this.buttonSlots();
    return this.buttonSlots().filter(slot => normalizeSearch([
      String(slot.num),
      slot.displayName,
      slot.cat.name,
      ...slot.cat.codes.flatMap(c => [c.diagnosticCode, c.diagnosticName]),
    ].join(' ')).includes(q));
  });

  onCategorySearch(value: string): void {
    this.categorySearch.set(value);
  }

  clearCategorySearch(): void {
    this.categorySearch.set('');
  }

  /** Clasifica desde la lista; la búsqueda se limpia para la siguiente imagen. */
  classifyFromList(num: number): void {
    this.classifyBySlot(num - 1);
    this.clearCategorySearch();
  }

  readonly totalCodes = computed(() =>
    this.categories().reduce((sum, c) => sum + c.codes.length, 0)
  );

  readonly totalImages = computed(() => this.images().length);

  readonly currentImage = computed(() =>
    this.images()[this.currentIndex()] ?? null
  );

  readonly progressPct = computed(() => {
    const total = this.totalImages();
    return total > 0 ? Math.round((this.classifiedCount() / total) * 100) : 0;
  });

  readonly dragTransform = computed(() => {
    const { x, y } = this.dragOffset();
    const rot = x * 0.04;
    return `translate(${x}px, ${y}px) rotate(${rot}deg)`;
  });

  readonly dragTargetSlot = computed(() => {
    const dir = this.dragDirection();
    if (dir === null) return null;
    return this.tinderSlots()[dir] ?? null;
  });

  // Aparece a partir de 15px y alcanza opacidad total a la mitad del umbral
  readonly dragProgress = computed(() => {
    const { x, y } = this.dragOffset();
    const dist = Math.max(Math.abs(x), Math.abs(y));
    return Math.min(1, Math.max(0, (dist - 15) / (DRAG_THRESHOLD * 0.5)));
  });

  constructor(
    private datasetService:                   DatasetService,
    private datasetCategoryService:           DatasetCategoryService,
    private diagnosticCategoryDatasetService: DiagnosticCategoryDatasetService,
    private internalService:                  InternalServicesService,
    private doctorService:                    DoctorService,
    private medicalImageTypeService:          MedicalImageTypeService,
    private medicalImageService:              MedicalImageService,
    private imageDiagnosticService:           ImageDiagnosticService,
    private imageDoctorDiagnosticsService:    ImageDoctorDiagnosticsService,
    private securityService:                  SecurityService,
  ) {}

  ngOnInit(): void {
    const userId = this.securityService.getCurrentSession()?.user?.id;
    if (!userId) { this.router.navigate(['/login']); return; }

    this.routeSub = this.route.paramMap.subscribe(params => {
      const imageTypeId = Number(params.get('imageTypeId'));
      if (!imageTypeId) { this.router.navigate(['/datasets']); return; }
      this.imageTypeId = imageTypeId;

      this.dataset.set(null);
      this.detail.set(null);
      this.categories.set([]);
      this.images.set([]);
      this.currentIndex.set(0);
      this.classifiedCount.set(0);
      this.validateAndLoad(imageTypeId, userId);
    });
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
    clearTimeout(this.toastTimer);
  }

  // ─── KEYBOARD ────────────────────────────────────────────────────────────────
  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (this.loading() || this.classifying()) return;
    if (this.detail()) {
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); this.finishDetail(); }
      return;
    }
    if (!this.tinderMode()) return;
    switch (e.key) {
      case 'ArrowUp':    e.preventDefault(); this.classifyBySlot(0); break;
      case 'ArrowLeft':  e.preventDefault(); this.classifyBySlot(1); break;
      case 'ArrowRight': e.preventDefault(); this.classifyBySlot(2); break;
      case 'ArrowDown':  e.preventDefault(); this.classifyBySlot(3); break;
      case 'd': case 'D': this.discard(); break;
      case 'Escape': this.showKeyboardHint.set(false); break;
    }
  }

  // ─── DRAG ────────────────────────────────────────────────────────────────────
  onPointerDown(e: PointerEvent): void {
    if (!this.currentImage() || this.detail()) return;
    this.dragActive = true;
    this.dragStart = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }

  onPointerMove(e: PointerEvent): void {
    if (!this.dragActive) return;
    const dx = e.clientX - this.dragStart.x;
    const dy = e.clientY - this.dragStart.y;
    this.dragOffset.set({ x: dx, y: dy });

    // Highlight the target slot while dragging
    const adx = Math.abs(dx), ady = Math.abs(dy);
    if (adx < 20 && ady < 20) { this.dragDirection.set(null); return; }
    if (adx > ady) this.dragDirection.set(dx > 0 ? 2 : 1);
    else           this.dragDirection.set(dy > 0 ? 3 : 0);
  }

  onPointerUp(e: PointerEvent): void {
    if (!this.dragActive) return;
    this.dragActive = false;
    const { x, y } = this.dragOffset();
    const ax = Math.abs(x), ay = Math.abs(y);

    if (Math.max(ax, ay) >= DRAG_THRESHOLD) {
      let slotIndex: number;
      if (ax > ay) slotIndex = x > 0 ? 2 : 1;
      else         slotIndex = y > 0 ? 3 : 0;
      this.classifyBySlot(slotIndex);
    }

    this.dragOffset.set({ x: 0, y: 0 });
    this.dragDirection.set(null);
  }

  // ─── ACTIONS ─────────────────────────────────────────────────────────────────
  classifyBySlot(slotIndex: number): void {
    if (this.classifying() || this.detail()) return;

    const slots = this.tinderMode() ? this.tinderSlots() : this.buttonSlots();
    if (slotIndex >= slots.length) return;

    const image = this.currentImage();
    if (!image?.id) return;

    const cat = slots[slotIndex].cat;

    this.classifying.set(true);

    // Un deslizamiento = un POST (ADR-010). Los sub-diagnósticos son opcionales y van después.
    this.imageDiagnosticService.classify({
      doctorId:          this.doctorId,
      medicalImgId:      image.id,
      datasetCategoryId: cat.categoryId,
    }).subscribe({
      next: (res) => {
        this.classifying.set(false);
        const classification = res.data;
        if (!res.success || !classification?.id) {
          this.showToast(apiErrorMessage(res, 'No se pudo registrar la clasificación.'), 'error');
          return;
        }
        this.showToast(res.message || 'Clasificación guardada correctamente.', 'success');
        this.queue.decrement(this.imageTypeId);   // el contador del menú baja en vivo

        const options = classification.diagnostics ?? [];
        // Sin precisión activada (o sin opciones): queda clasificada solo por la categoría.
        if (!this.refineEnabled() || options.length === 0) {
          this.advanceImage();
          return;
        }
        // Panel opcional: el doctor puede precisar sub-diagnósticos de la categoría o seguir.
        this.detail.set({
          classificationId: classification.id,
          categoryName:     classification.datasetCategory?.name || this.getCategoryName(cat),
          options,
          added:            {},
        });
      },
      error: (err) => {
        this.classifying.set(false);
        this.showToast(apiErrorMessage(err, 'Error al guardar la clasificación.'), 'error');
      },
    });
  }

  // ─── SUB-DIAGNÓSTICOS (OPCIONALES) ─────────────────────────────────────────────
  toggleRefine(): void {
    const next = !this.refineEnabled();
    this.refineEnabled.set(next);
    try { localStorage.setItem(REFINE_KEY, next ? '1' : '0'); } catch { /* modo privado: solo en memoria */ }
  }

  isDetailAdded(diagnosticId: number | undefined): boolean {
    return diagnosticId != null && this.detail()?.added[diagnosticId] != null;
  }

  /** Agrega o quita un sub-diagnóstico de la clasificación recién creada. */
  toggleDetail(diag: MedicalDiagnostic): void {
    const panel = this.detail();
    if (!panel || diag.id == null || this.savingDetail()) return;
    const diagnosticId = diag.id;
    const existingId = panel.added[diagnosticId];

    this.savingDetail.set(true);
    if (existingId != null) {
      this.imageDoctorDiagnosticsService.delete(existingId).subscribe({
        next: () => {
          this.savingDetail.set(false);
          this.detail.update(p => {
            if (!p) return p;
            const added = { ...p.added };
            delete added[diagnosticId];
            return { ...p, added };
          });
        },
        error: (err) => {
          this.savingDetail.set(false);
          this.showToast(apiErrorMessage(err, 'No se pudo quitar el sub-diagnóstico.'), 'error');
        },
      });
      return;
    }

    this.imageDoctorDiagnosticsService.create({
      imageDiagnosticId:   panel.classificationId,
      medicalDiagnosticId: diagnosticId,
    }).subscribe({
      next: (res) => {
        this.savingDetail.set(false);
        const id = res.data?.id;
        if (!res.success || id == null) {
          this.showToast(apiErrorMessage(res, 'No se pudo agregar el sub-diagnóstico.'), 'error');
          return;
        }
        this.detail.update(p => p ? { ...p, added: { ...p.added, [diagnosticId]: id } } : p);
      },
      error: (err) => {
        this.savingDetail.set(false);
        this.showToast(apiErrorMessage(err, 'No se pudo agregar el sub-diagnóstico.'), 'error');
      },
    });
  }

  /** Cierra el panel de sub-diagnósticos y pasa a la siguiente imagen. */
  finishDetail(): void {
    if (this.savingDetail()) return;
    this.detail.set(null);
    this.advanceImage();
  }

  discard(): void {
    this.advanceImage();
  }

  markUnsure(): void {
    this.advanceImage();
  }

  private advanceImage(): void {
    this.classifiedCount.update(c => c + 1);
    this.currentIndex.update(i => i + 1);
  }

  // ─── DATA LOADING ────────────────────────────────────────────────────────────
  private validateAndLoad(imageTypeId: number, userId: string): void {
    this.loading.set(true);

    this.internalService.existRelationWithDoctor(userId).pipe(
      switchMap((isDoctor) => {
        if (!isDoctor) {
          this.showToast('Acceso restringido: no tiene perfil de médico.', 'error');
          setTimeout(() => this.router.navigate(['/datasets']), 2000);
          return of(null);
        }
        return forkJoin({
          doctor:    this.doctorService.findByUserId(userId),
          imageType: this.medicalImageTypeService.findById(imageTypeId),
          // Sin dataset activo la API responde 400; aquí se trata como "no disponible".
          dataset:   this.datasetService.findByMedicalImageTypeId(imageTypeId).pipe(
            catchError(() => of({ success: false, message: '' } as ApiResponse<DatasetExtended>))
          ),
        });
      }),
      switchMap((result) => {
        if (!result) return of(null);

        const doctor    = result.doctor.data;
        const imageType = result.imageType.data;
        const dataset   = result.dataset.data;

        if (!doctor || !imageType) {
          this.showToast('No se pudo obtener la información necesaria.', 'error');
          setTimeout(() => this.router.navigate(['/datasets']), 2000);
          return of(null);
        }

        if (!dataset) {
          this.showToast(
            `La clasificación de "${imageType.name}" no está disponible: aún no se ha definido un dataset.`,
            'error'
          );
          setTimeout(() => this.router.navigate(['/datasets']), 3500);
          return of(null);
        }

        this.dataset.set(dataset);

        const evaluationAreaId = imageType.evaluationArea?.id;
        if (!evaluationAreaId) {
          this.showToast(`El tipo de imagen "${imageType.name}" no tiene área de evaluación asignada.`, 'error');
          setTimeout(() => this.router.navigate(['/datasets']), 2000);
          return of(null);
        }

        return this.internalService.existsDoctorInArea(doctor.id!, evaluationAreaId).pipe(
          switchMap((hasAccess) => {
            if (!hasAccess) {
              this.showToast('No tiene permisos para clasificar este tipo de imagen médica.', 'error');
              setTimeout(() => this.router.navigate(['/datasets']), 2000);
              return of(null);
            }
            return of({ datasetId: dataset.id!, imageTypeId, doctorId: doctor.id! });
          })
        );
      })
    ).subscribe({
      next: (result) => {
        if (result) {
          this.doctorId = result.doctorId;
          this.loadAll(result.datasetId, result.imageTypeId);
        } else {
          this.loading.set(false);
        }
      },
      error: (err) => {
        this.showToast(apiErrorMessage(err, 'Error al validar el acceso.'), 'error');
        this.loading.set(false);
      },
    });
  }

  private loadAll(datasetId: number, imageTypeId: number): void {
    forkJoin({
      categories: this.datasetCategoryService.findByDatasetId(datasetId),
      images:     this.medicalImageService.findMyUndiagnosedByMedicalImageType(imageTypeId),
    }).subscribe({
      next: ({ categories, images }) => {
        const cats = categories.data ?? [];
        this.images.set(images.data ?? []);
        this.queue.set(imageTypeId, (images.data ?? []).length);   // sincroniza el contador del menú

        if (cats.length === 0) { this.loading.set(false); return; }

        forkJoin(
          cats.map(c => this.diagnosticCategoryDatasetService.findByDatasetCategoryId(c.id!))
        ).subscribe({
          next: (assocResults) => {
            // Solo las categorías con sub-diagnósticos: clasificar en una vacía deja la imagen
            // sin diagnósticos (el backend también lo rechaza).
            const built: ClassifyCategory[] = cats
              .map((c, i) => ({
                categoryId: c.id!,
                numValue:   c.numValue,
                name:       c.name ?? '',
                codes:      (assocResults[i].data ?? []).map(a => a.medicalDiagnostic),
              }))
              .filter(c => c.codes.length > 0);
            this.categories.set(built);
            this.loading.set(false);
          },
          error: (err) => {
            this.showToast(apiErrorMessage(err, 'Error al cargar los sub-diagnósticos'), 'error');
            this.loading.set(false);
          },
        });
      },
      error: (err) => {
        this.showToast(apiErrorMessage(err, 'Error al cargar los datos'), 'error');
        this.loading.set(false);
      },
    });
  }

  getCategoryName(cat: ClassifyCategory): string {
    if (cat.name.trim()) return cat.name.trim();
    if (cat.codes.length === 0) return `Categoría ${cat.numValue}`;
    if (cat.codes.length === 1) return cat.codes[0].diagnosticName;
    return cat.codes.map(c => c.diagnosticCode).join(', ');
  }

  private showToast(message: string, type: 'success' | 'error'): void {
    this.toast.set({ message, type });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3500);
  }
}
