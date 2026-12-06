import { Component, OnDestroy, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MaterialModule } from 'src/app/material.module';
import { ProfileService } from '@app/services/profile-service';
import { SecurityService } from '@app/services/ms-security/security';
import { Router } from '@angular/router';
import { Subject, catchError, of, takeUntil } from 'rxjs';
import { map } from 'rxjs/operators';
import { Profile } from '@app/models/Profile';
import { SecureImageCache } from '@app/services/ms-clasificator/secure-image.service';

@Component({
  selector: 'app-profile-dropdown',
  standalone: true,
  imports: [RouterModule, MaterialModule],
  templateUrl: './profile-dropdown.component.html',
  styleUrl: './profile-dropdown.component.scss',
})
export class ProfileDropdownComponent implements OnInit, OnDestroy {
  /** Foto del perfil; null = se muestran las iniciales. */
  activePhoto: string | null = null;
  userName = '';
  userEmail = '';
  initials = '';
  private readonly destroy$ = new Subject<void>();

  private readonly ROUTES = {
    profile: ['/profile'],
    edit: ['/profile', 'edit'],
    login: ['/authentication', 'login'],
  } as const;

  constructor(
    private profileService: ProfileService,
    private securityService: SecurityService,
    private router: Router,
    private secureImages: SecureImageCache,
  ) {}

  ngOnInit(): void {
    const session = this.securityService.getCurrentSession();
    const sessionUser = session?.user;
    if (!sessionUser?.id) return;
    this.userName = sessionUser.name ?? '';
    this.userEmail = sessionUser.email ?? '';
    this.initials = this.userName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

    this.profileService.profilePhotoChanges.pipe(takeUntil(this.destroy$)).subscribe((photo) => {
      this.activePhoto = photo || null;
    });

    this.profileService.getProfileByUserID(sessionUser.id).pipe(
      map((response) => response.data ?? null),
      takeUntil(this.destroy$),
      catchError(() => of(null))
    ).subscribe((profile: Profile | null) => {
      this.profileService.setProfilePhoto(profile?.photo || null);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  goToProfile(): void {
    this.router.navigate(this.ROUTES.profile);
  }

  goToEdit(): void {
    this.router.navigate(this.ROUTES.edit);
  }

  logout(): void {
    this.secureImages.clear();   // no dejar imágenes médicas en memoria (ADR-014)
    this.securityService.logout();
    this.router.navigate(['auth/login']);
  }

}
