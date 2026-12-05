import { Directive, ElementRef, Input, OnChanges, OnDestroy, Renderer2, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { SecureImageService } from '@app/services/ms-clasificator/secure-image.service';

/**
 * Muestra una imagen médica protegida (ADR-014, fase 4).
 *
 *   <img [appSecureImage]="image.id" alt="Imagen médica" />
 *
 * Pide los bytes a `GET /api/medical-images/{id}/content` con el JWT, los muestra con un
 * `blob:` y lo libera al cambiar de imagen o al destruirse. Mientras carga agrega la clase
 * `secure-image--loading`; si falla, `secure-image--error` (y queda sin `src`).
 *
 * Transición: si el backend todavía no tiene `/content` (404 de ruta) y se pasa
 * `secureImageFallback` (la URL pre-firmada vieja), se usa esa URL. Quitar cuando el
 * endpoint esté desplegado en todos los entornos y nginx deje de exponer `/api/minio`.
 */
@Directive({
  selector: 'img[appSecureImage]',
  standalone: true,
})
export class SecureImageDirective implements OnChanges, OnDestroy {
  @Input('appSecureImage') imageId: number | null | undefined;
  @Input() secureImageFallback: string | null | undefined;

  private el = inject<ElementRef<HTMLImageElement>>(ElementRef);
  private renderer = inject(Renderer2);
  private images = inject(SecureImageService);

  private objectUrl: string | null = null;
  private sub?: Subscription;

  ngOnChanges(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.release();
  }

  private load(): void {
    this.sub?.unsubscribe();
    this.release();
    this.setState(null);

    if (this.imageId == null) return;
    this.setState('loading');

    this.sub = this.images.content(this.imageId).subscribe({
      next: (blob) => {
        this.objectUrl = URL.createObjectURL(blob);
        this.renderer.setAttribute(this.el.nativeElement, 'src', this.objectUrl);
        this.setState(null);
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 404 && this.secureImageFallback) {
          this.renderer.setAttribute(this.el.nativeElement, 'src', this.secureImageFallback);
          this.setState(null);
          return;
        }
        this.setState('error');
      },
    });
  }

  /** Libera el blob anterior para no dejar la imagen en memoria. */
  private release(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.renderer.removeAttribute(this.el.nativeElement, 'src');
  }

  private setState(state: 'loading' | 'error' | null): void {
    const el = this.el.nativeElement;
    this.renderer.removeClass(el, 'secure-image--loading');
    this.renderer.removeClass(el, 'secure-image--error');
    if (state) this.renderer.addClass(el, `secure-image--${state}`);
  }
}
