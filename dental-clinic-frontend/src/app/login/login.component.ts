import { ChangeDetectorRef, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from './auth.service';
import { SessionService, UserRole, workspaceFor } from '../core/auth/session.service';
import { LanguageSwitcherComponent } from '../core/i18n/language-switcher.component';
const CLINICAL_SCENES = [
  { photo: 'clinic-consultation.webp', name: 'Patient visits', description: 'Keep appointments and visit details within reach.' },
  { photo: 'clinic-team.webp', name: 'Care team', description: 'Coordinate the day across the front desk and care team.' },
  { photo: 'clinic-room.webp', name: 'Clinic operations', description: 'Manage the everyday work that supports patient care.' },
];

@Component({
  selector: 'app-login',
  imports: [FormsModule, LanguageSwitcherComponent, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent implements OnInit {
  username = '';
  password = '';

  isLoading = false;
  isSuccess = false;
  shakeCard = false;
  usernameError = '';
  passwordError = '';
  loginError = '';
  passwordVisible = false;
  capsLock = false;
  readonly scenes = CLINICAL_SCENES;
  readonly activeScene = signal(0);
  private readonly cdr = inject(ChangeDetectorRef);
  private galleryStart: number | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly session: SessionService,
  ) {}

  ngOnInit(): void {
    const user = this.session.currentUser;
    if (this.session.isAuthenticated && user) {
      void this.router.navigateByUrl(this.destinationFor(user.role), { replaceUrl: true });
    }
  }

  changeScene(step: number): void {
    this.activeScene.update((index) => (index + step + this.scenes.length) % this.scenes.length);
  }

  galleryKey(event: KeyboardEvent, gallery: HTMLElement): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const direction = getComputedStyle(gallery).direction === 'rtl' ? -1 : 1;
    this.changeScene(event.key === 'ArrowRight' ? direction : -direction);
  }

  startSwipe(event: TouchEvent): void {
    this.galleryStart = event.touches[0]?.clientX ?? null;
  }

  endSwipe(event: TouchEvent, gallery: HTMLElement): void {
    const start = this.galleryStart;
    this.galleryStart = null;
    const end = event.changedTouches[0]?.clientX;
    if (start === null || end === undefined || Math.abs(end - start) < 45) return;
    const direction = getComputedStyle(gallery).direction === 'rtl' ? -1 : 1;
    this.changeScene(end < start ? direction : -direction);
  }

  updateCapsLock(event: KeyboardEvent): void {
    this.capsLock = event.getModifierState('CapsLock');
  }

  moveGlow(event: PointerEvent, panel: HTMLElement): void {
    if (event.pointerType !== 'mouse') return;
    const bounds = panel.getBoundingClientRect();
    panel.style.setProperty('--glow-x', `${event.clientX - bounds.left}px`);
    panel.style.setProperty('--glow-y', `${event.clientY - bounds.top}px`);
  }

  login(usernameInput: HTMLInputElement, passwordInput: HTMLInputElement): void {
    if (this.isLoading || this.isSuccess) return;
    this.usernameError = this.username.trim() ? '' : 'Username is required.';
    this.passwordError = this.password.trim() ? '' : 'Password is required.';
    this.loginError = '';
    this.isSuccess = false;

    if (this.usernameError || this.passwordError) {
      (this.usernameError ? usernameInput : passwordInput).focus();
      this.triggerShake();
      return;
    }

    this.isLoading = true;

    this.authService
      .login({
        username: this.username.trim(),
        password: this.password,
      })
      .subscribe({
        next: (response) => {
          this.isLoading = false;
          this.isSuccess = true;
          this.cdr.markForCheck();

          void this.router.navigateByUrl(this.destinationFor(response.role), { replaceUrl: true });
        },

        error: (error: HttpErrorResponse) => {
          this.isLoading = false;
          this.isSuccess = false;
          this.loginError = this.getLoginErrorMessage(error);
          this.triggerShake();
          this.cdr.markForCheck();
        },
      });
  }

  private getLoginErrorMessage(error: HttpErrorResponse): string {
    const messages = error.error?.messages;
    if (Array.isArray(messages) && messages.length) {
      return messages.join(' ');
    }
    if (typeof error.error?.message === 'string') {
      return error.error.message;
    }
    if (error.status === 429) {
      return 'Too many failed attempts. Please wait a few minutes before trying again.';
    }

    if (error.status === 0) {
      return 'Sign-in is temporarily unavailable. Please try again shortly.';
    }

    return error.status === 401
      ? 'Invalid username or password.'
      : 'Login service is unavailable.';
  }

  private destinationFor(role: UserRole): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    const workspace = workspaceFor(role);
    return returnUrl && (returnUrl === workspace || returnUrl.startsWith(`${workspace}/`))
      ? returnUrl
      : this.authService.getRedirectUrl(role);
  }

  private triggerShake(): void {
    this.shakeCard = false;
    setTimeout(() => {
      this.shakeCard = true;
      this.cdr.markForCheck();
    });
  }
}
