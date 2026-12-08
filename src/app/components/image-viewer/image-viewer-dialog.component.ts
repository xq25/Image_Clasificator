import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { MedicalImg } from '@models/ms-clasificator/MedicalImage/MedicalImg';
import { SecureImageDirective, SecureImageState } from '@app/components/secure-image/secure-image.directive';
import { SecureImageService } from '@app/services/ms-clasificator/secure-image.service';
import { downloadFileName, isPreviewable, saveBlob } from './medical-image-file';

export interface ImageViewerData {
  images: MedicalImg[];
  /** Imagen con la que abre (por defecto la primera). */
  index?: number;
  /** Da formato a `createdAt`; si no se pasa, se muestra tal cual. */
  formatDate?: (date?: Date | string) => string;
}

/**
 * Visor ampliado de las imágenes de una visita (ADR-014, DD-009).
 *
 *   this.dialog.open(ImageViewerDialogComponent, { data: { images, index }, ... });
 *
 * Muestra la imagen con `appSecureImage` y permite pasar a la anterior o la siguiente
 * con los botones o con ← y →. TIFF y DICOM no se ven en `<img>`: para ellos, y cuando
 * la carga falla, muestra un ícono y el botón "Descargar".
 */
@Component({
  selector: 'app-image-viewer-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, SecureImageDirective],
  templateUrl: './image-viewer-dialog.component.html',
  styleUrl: './image-viewer-dialog.component.scss',
})
export class ImageViewerDialogComponent {
  private data = inject<ImageViewerData>(MAT_DIALOG_DATA);
  private dialogRef = inject(MatDialogRef<ImageViewerDialogComponent>);
  private secureImages = inject(SecureImageService);

  readonly images = this.data.images;
  readonly index = signal(Math.min(Math.max(this.data.index ?? 0, 0), Math.max(this.images.length - 1, 0)));
  readonly current = computed(() => this.images[this.index()]);
  readonly state = signal<SecureImageState>('loading');
  readonly downloading = signal(false);
  readonly downloadError = signal(false);

  readonly previewable = computed(() => !!this.current() && isPreviewable(this.current()));
  /** Ícono y descarga: tipo no visible en `<img>` o la carga falló. */
  readonly showFallback = computed(() => !this.previewable() || this.state() === 'error');

  formatDate(date?: Date | string): string {
    if (this.data.formatDate) return this.data.formatDate(date);
    return date ? String(date) : '—';
  }

  prev(): void {
    if (this.index() > 0) this.go(this.index() - 1);
  }

  next(): void {
    if (this.index() < this.images.length - 1) this.go(this.index() + 1);
  }

  private go(i: number): void {
    this.index.set(i);
    this.state.set('loading');
    this.downloadError.set(false);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') this.prev();
    else if (event.key === 'ArrowRight') this.next();
  }

  download(): void {
    const img = this.current();
    if (img?.id == null || this.downloading()) return;
    this.downloading.set(true);
    this.downloadError.set(false);
    this.secureImages.content(img.id).subscribe({
      next: (blob) => {
        saveBlob(blob, downloadFileName(img));
        this.downloading.set(false);
      },
      error: () => {
        this.downloading.set(false);
        this.downloadError.set(true);
      },
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
