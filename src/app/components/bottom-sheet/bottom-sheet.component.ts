import {
  AfterViewInit, Component, ElementRef, HostListener, OnDestroy, ViewChild, input, output,
} from '@angular/core';

/**
 * Hoja inferior única para ver, crear y editar un elemento (docs/diseno/DD-004).
 *
 * Uso: la página decide cuándo mostrarla con @if y proyecta su cabecera y cuerpo.
 * Lo marcado con `sheetHeader` (título, X, avisos) queda fijo arriba; el resto se desplaza.
 *
 *   @if (panelOpen()) {
 *     <app-bottom-sheet ariaLabel="Detalle del tipo de imagen" (closed)="closePanel()">
 *       <div sheetHeader class="panel-header">…</div>
 *       <div class="panel-body">…</div>
 *     </app-bottom-sheet>
 *   }
 *
 * Se cierra con el fondo, con Esc o con el botón de cierre que traiga el contenido.
 */
@Component({
  selector: 'app-bottom-sheet',
  standalone: true,
  templateUrl: './bottom-sheet.component.html',
  styleUrl: './bottom-sheet.component.scss',
})
export class BottomSheetComponent implements AfterViewInit, OnDestroy {
  /** Nombre accesible del diálogo (lectores de pantalla). */
  ariaLabel = input<string>('Panel');
  /** Ancho máximo en escritorio: 'md' (720px), 'lg' (960px, por defecto) o 'xl' (1200px). */
  size = input<'md' | 'lg' | 'xl'>('lg');

  closed = output<void>();

  @ViewChild('sheet') private sheetRef!: ElementRef<HTMLElement>;
  private previousOverflow = '';
  private previousFocus: HTMLElement | null = null;

  constructor(private host: ElementRef<HTMLElement>) {
    // Evita que la página de fondo se desplace mientras la hoja está abierta.
    this.previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    this.previousFocus = document.activeElement as HTMLElement | null;
  }

  ngAfterViewInit(): void {
    // El contenido del layout (mat-sidenav-content) crea su propio contexto de apilamiento
    // y dejaría el menú lateral por encima. Se mueve la hoja a <body> mientras está abierta;
    // el contenido proyectado conserva sus estilos y eventos.
    document.body.appendChild(this.host.nativeElement);
    this.sheetRef?.nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.host.nativeElement.remove();
    document.body.style.overflow = this.previousOverflow;
    this.previousFocus?.focus?.({ preventScroll: true });
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    // Si Esc ya lo usó otro control (p. ej. cerrar un mat-select o un menú),
    // o hay un desplegable abierto, no se cierra la hoja: se perdería el formulario.
    if (event.defaultPrevented || document.querySelector('.cdk-overlay-pane:not(:empty)')) return;
    this.closed.emit();
  }

  close(): void {
    this.closed.emit();
  }
}
