import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { MaterialModule } from '@app/material.module';
import { ProfileService } from '@app/services/profile-service';
import { PhotoService } from '@app/services/ms-security/photo-service';
import { SecurityService } from '@app/services/ms-security/security';
import { UserService } from '@app/services/ms-security/user-service';
import { Profile } from '@app/models/Profile';
import { User } from '@app/models/User';

type ProfileTab = 'account' | 'notifications' | 'bills' | 'security';

interface NotificationPrefs {
  emailUpdates: boolean;
  securityAlerts: boolean;
  productNews: boolean;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, MaterialModule],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {

  loading = signal(true);
  saving = signal(false);
  /** Subiendo o quitando la foto: se guarda en el perfil al momento, sin esperar a "Guardar". */
  photoBusy = signal(false);
  errorMessage = signal<string | null>(null);
  successMessage = signal<string | null>(null);
  previewUrl = signal<string | null>(null);
  selectedTabIndex = 0;

  currentSessionUserId = '';
  profileId = '';
  /** Teléfono y foto tal como están guardados: la foto se guarda sobre esto, no sobre lo que está escrito. */
  private savedProfile: { phone: string; photo: string } = { phone: '', photo: '' };

  userForm: User = {};
  profileForm: Partial<Profile> = {};

  notifications: NotificationPrefs = {
    emailUpdates: true,
    securityAlerts: true,
    productNews: false,
  };

  constructor(
    private router: Router,
    private securityService: SecurityService,
    private profileService: ProfileService,
    private userService: UserService,
    private photoService: PhotoService,
  ) {}

  ngOnInit(): void {
    this.loadProfile();
  }

  private loadProfile(): void {
    const session = this.securityService.getCurrentSession();
    const sessionUser = session?.user;

    if (!sessionUser?.id) {
      this.loading.set(false);
      this.errorMessage.set('No se encontró una sesión activa.');
      return;
    }

    this.currentSessionUserId = sessionUser.id;

    forkJoin({
      user: this.userService.getUserById(sessionUser.id).pipe(
        map((response) => response.data ?? sessionUser as User),
        catchError(() => of(sessionUser as User))
      ),
      profile: this.profileService.getProfileByUserID(sessionUser.id).pipe(
        map((response) => response.data ?? null),
        catchError(() => of(null))
      )
    }).subscribe({
      next: ({ user, profile }) => {
        const profileUser = profile?.user;
        const loadedPhoto = profile?.photo || null;

        this.userForm = {
          id: profileUser?.id || user?.id || sessionUser.id,
          name: profileUser?.name || user?.name || sessionUser.name || '',
          email: profileUser?.email || user?.email || sessionUser.email || '',
        };

        this.savedProfile = { phone: profile?.phone || '', photo: profile?.photo || '' };

        if (profile) {
          this.profileId = profile.id;
          this.profileForm = {
            phone: profile.phone || '',
            photo: profile.photo || '',
          };
        } else {
          this.profileForm = { phone: '', photo: '' };
        }

        this.previewUrl.set(loadedPhoto);
        this.profileService.setProfilePhoto(loadedPhoto);

        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('No se pudo cargar el perfil.');
      }
    });
  }

  onTabChanged(index: number): void {
    this.selectedTabIndex = index;
  }

  /** Sube la foto y la guarda en el perfil de inmediato; el servidor borra la anterior (ADR-021). */
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permite volver a elegir el mismo archivo
    if (!file || this.photoBusy()) return;

    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.photoBusy.set(true);

    this.photoService.uploadPhoto(file).subscribe({
      next: (response) => this.persistPhoto(response.url, 'Foto actualizada.'),
      error: (err) => {
        this.photoBusy.set(false);
        this.errorMessage.set(err.error?.message || 'No se pudo subir la foto.');
      }
    });
  }

  /** Quita la foto y guarda el perfil de inmediato; el servidor borra el archivo (ADR-021). */
  resetPhoto(): void {
    if (!this.savedProfile.photo || this.photoBusy()) return;

    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.photoBusy.set(true);
    this.persistPhoto('', 'Foto quitada.');
  }

  /**
   * Guarda solo la foto, sobre el teléfono ya guardado (no el que esté escrito sin guardar).
   * Si el perfil no existe todavía, lo crea. La cabecera se entera por setProfilePhoto.
   */
  private persistPhoto(photo: string, message: string): void {
    const payload: Profile = {
      id: this.profileId,
      phone: this.savedProfile.phone,
      photo,
      user: this.userForm,
    };
    const request = this.profileId
      ? this.profileService.updateProfile(this.profileId, payload)
      : this.profileService.createProfile(payload);

    request.subscribe({
      next: (response) => {
        const saved = response.data;
        this.photoBusy.set(false);
        if (!saved) {
          this.errorMessage.set('No se pudo guardar la foto.');
          return;
        }
        if (!this.profileId) this.profileId = saved.id;

        const savedPhoto = saved.photo || '';
        this.savedProfile.photo = savedPhoto;
        this.profileForm.photo = savedPhoto;
        this.previewUrl.set(savedPhoto || null);
        this.profileService.setProfilePhoto(savedPhoto || null);
        this.successMessage.set(message);
      },
      error: (err) => {
        this.photoBusy.set(false);
        this.errorMessage.set(err.error?.message || 'No se pudo guardar la foto.');
      }
    });
  }

  saveProfile(): void {
    if (this.saving()) return;

    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.saving.set(true);

    const applyProfileUpdate = () => {
      const payload: Profile = {
        id: this.profileId,
        phone: this.profileForm.phone,
        photo: this.savedProfile.photo, // la foto se guarda aparte, al subirla o quitarla
        user: this.userForm,
      };

      const request = this.profileId
        ? this.profileService.updateProfile(this.profileId, payload)
        : this.profileService.createProfile(payload);

      request.subscribe({
        next: (response) => {
          const savedProfile = response.data;
          if (!savedProfile) {
            this.saving.set(false);
            this.errorMessage.set('No se pudo actualizar el perfil.');
            return;
          }

          if (!this.profileId) {
            this.profileId = savedProfile.id;
          }

          this.profileForm.phone = savedProfile.phone || this.profileForm.phone;
          this.savedProfile.phone = savedProfile.phone || '';
          this.saving.set(false);
          this.successMessage.set('Perfil actualizado correctamente.');
        },
        error: () => {
          this.saving.set(false);
          this.errorMessage.set('No se pudo actualizar el perfil.');
        }
      });
    };

    const updateUser = () => {
      if (!this.userForm.id) {
        this.saving.set(false);
        this.errorMessage.set('No se pudo identificar el usuario actual.');
        return;
      }

      this.userService.updateUser(this.userForm.id, this.userForm).subscribe({
        next: (response) => {
          const updatedUser = response.data;
          if (!updatedUser) {
            this.saving.set(false);
            this.errorMessage.set('No se pudo actualizar el usuario.');
            return;
          }

          this.userForm = {
            ...this.userForm,
            ...updatedUser,
          };

          const currentSession = this.securityService.getCurrentSession();
          if (currentSession) {
            this.securityService.saveSession({
              ...currentSession,
              user: {
                ...currentSession.user,
                ...updatedUser,
              },
            });
          }

          applyProfileUpdate();
        },
        error: () => {
          this.saving.set(false);
          this.errorMessage.set('No se pudo actualizar el usuario.');
        }
      });
    };

    updateUser();
  }

  goBack(): void {
    this.router.navigate(['/profile']);
  }

  getInitials(): string {
    const name = this.userForm.name || 'Profile';
    return name
      .split(' ')
      .filter(Boolean)
      .map((word) => word[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }

  /** Foto real del perfil; '' = sin foto (se muestran las iniciales, no un avatar de muestra). */
  get activePhoto(): string {
    return this.previewUrl() || '';
  }

}
