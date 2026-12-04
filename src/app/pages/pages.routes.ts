import { Routes } from '@angular/router';
import { PanelComponent } from './panel/panel.component';

/** Panel de inicio con datos reales según quién entra (docs/diseno/DD-008). */
export const PagesRoutes: Routes = [
  {
    path: '',
    component: PanelComponent,
    data: { title: 'Panel' },
  },
];
