import { Component, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatIconModule } from '@angular/material/icon';
import { SideBarService } from '@app/services/side-bar.service';
import { SidebarRoute } from '@app/models/sideBarRules';

/** Una pantalla a la que se puede ir. */
interface QuickNavEntry {
  label: string;
  /** Sección o grupo, p. ej. "Clasificación · Cardiología General". */
  context: string;
  icon: string;
  route: string;
  /** Texto normalizado para buscar sin tildes ni mayúsculas. */
  haystack: string;
}

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Buscador "Ir a…" del header (docs/diseno/DD-007).
 * Busca entre las pantallas del menú lateral que el usuario puede ver (mismos permisos),
 * incluidos los tipos de imagen a clasificar. Atajo: Ctrl+K (⌘K en Mac).
 */
@Component({
  selector: 'app-quick-nav',
  standalone: true,
  imports: [MatAutocompleteModule, MatIconModule],
  templateUrl: './quick-nav.component.html',
  styleUrl: './quick-nav.component.scss',
})
export class QuickNavComponent {
  private sidebar = inject(SideBarService);
  private router = inject(Router);

  @ViewChild('input') private inputRef!: ElementRef<HTMLInputElement>;

  readonly query = signal('');

  /** Pantallas navegables: hojas del menú con ruta y no deshabilitadas. */
  private readonly entries = computed<QuickNavEntry[]>(() => {
    const out: QuickNavEntry[] = [];
    const walk = (routes: SidebarRoute[], context: string, icon?: string) => {
      for (const r of routes) {
        if (r.children?.length) {
          walk(r.children, `${context} · ${r.displayName}`, r.iconName);
        } else if (r.route && !r.disabled) {
          out.push({
            label: r.displayName,
            context,
            icon: r.iconName ?? icon ?? 'arrow_forward',
            route: r.route,
            haystack: normalize(`${r.displayName} ${context}`),
          });
        }
      }
    };
    for (const section of this.sidebar.sections()) walk(section.routes, section.navCap);
    return out;
  });

  readonly results = computed(() => {
    const terms = normalize(this.query().trim()).split(/\s+/).filter(Boolean);
    const all = this.entries();
    if (!terms.length) return all.slice(0, 8);
    return all.filter((e) => terms.every((t) => e.haystack.includes(t))).slice(0, 8);
  });

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.inputRef?.nativeElement.focus();
      this.inputRef?.nativeElement.select();
    }
  }

  onInput(value: string): void {
    this.query.set(value);
  }

  go(event: MatAutocompleteSelectedEvent): void {
    const entry = event.option.value as QuickNavEntry;
    this.router.navigateByUrl(entry.route);
    this.query.set('');
    if (this.inputRef) {
      this.inputRef.nativeElement.value = '';
      this.inputRef.nativeElement.blur();
    }
  }

  /** El input muestra vacío al elegir (navegamos, no autocompletamos). */
  displayNothing = (): string => '';
}
