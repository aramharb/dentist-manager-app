import { ChangeDetectorRef, Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from './auth.service';
import { SessionService, UserRole, workspaceFor } from '../core/auth/session.service';
import { LanguageSwitcherComponent } from '../core/i18n/language-switcher.component';
import { LoginInterface, ScreenLayout, defaultLayout, isBlockVisible, layoutText, visibleBlocks } from '../core/interface/interface.models';
import { StudioPreviewService } from '../core/interface/studio-preview.service';

/** The cabinet whose login page this browser showed last, so /login keeps that cabinet's look. */
export const CABINET_CODE_STORAGE_KEY = 'dental-clinic-cabinet-code';
const DEFAULT_PHOTO = 'wajih.jpg';

@Component({
  selector: 'app-login',
  imports: [FormsModule, CommonModule, LanguageSwitcherComponent, RouterLink],
  host: {
    '[style.--primary]': 'layout().accent',
    '[style.--primary-deep]': 'accentDeep()',
  },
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
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  /** Inside the studio's preview frame the page draws the manager's draft and signs nobody in. */
  private readonly studioPreview = inject(StudioPreviewService);

  /** Login page of the cabinet named in the URL (/login/<code>), as its manager arranged it. */
  private readonly cabinetCode = signal<string | null>(null);
  private readonly cabinet = signal<LoginInterface | null>(null);
  readonly layout = computed<ScreenLayout>(
    () => this.studioPreview.layoutFor('login') ?? this.cabinet()?.layout ?? defaultLayout('login'),
  );
  readonly leftBlocks = computed(() => visibleBlocks('login', this.layout(), 'left'));
  readonly showsPatientLink = computed(() => isBlockVisible(this.layout(), 'patient'));
  readonly accentDeep = computed(() => {
    const accent = this.layout().accent;
    return accent ? darken(accent, 0.8) : null;
  });
  readonly photoUrl = computed(() => {
    if (this.studioPreview.active()) return this.studioPreview.photoUrl() ?? DEFAULT_PHOTO;
    const cabinet = this.cabinet();
    const code = this.cabinetCode();
    if (!cabinet?.hasPhoto || !code) return DEFAULT_PHOTO;
    return `/api/public/login-interface/${encodeURIComponent(code)}/photo?v=${cabinet.version ?? 0}`;
  });
  usernameFocused = false;
  passwordFocused = false;

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly session: SessionService,
  ) {}

  ngOnInit(): void {
    if (this.studioPreview.active()) return;
    this.loadCabinetLayout();
    const user = this.session.currentUser;
    if (this.session.isAuthenticated && user) {
      void this.router.navigateByUrl(this.destinationFor(user.role), { replaceUrl: true });
    }
  }

  text(key: string): string {
    return layoutText('login', this.layout(), key);
  }

  /** Text written by the manager is shown as written, not run through the app's translations. */
  noTranslate(key: string): string | null {
    return key in this.layout().texts ? '' : null;
  }

  private loadCabinetLayout(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const fromUrl = this.route.snapshot.paramMap.get('code');
    const code = (fromUrl ?? localStorage.getItem(CABINET_CODE_STORAGE_KEY) ?? '').trim();
    if (!code) return;
    this.http.get<LoginInterface>(`/api/public/login-interface/${encodeURIComponent(code)}`).subscribe({
      next: (cabinet) => {
        this.cabinetCode.set(code);
        this.cabinet.set(cabinet);
        localStorage.setItem(CABINET_CODE_STORAGE_KEY, code);
      },
      error: (error: HttpErrorResponse) => {
        // An unknown or closed cabinet shows the neutral login page and is forgotten.
        if (error.status === 404) localStorage.removeItem(CABINET_CODE_STORAGE_KEY);
      },
    });
  }

  login(): void {
    if (this.studioPreview.active()) return;
    this.usernameError = this.username.trim() ? '' : 'Username is required.';
    this.passwordError = this.password.trim() ? '' : 'Password is required.';
    this.loginError = '';
    this.isSuccess = false;

    if (this.usernameError || this.passwordError || this.isLoading) {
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
      return 'Login service is unavailable. Start the backend API and try again.';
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

function darken(hex: string, factor: number): string {
  const parts = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * factor));
  return `#${parts.map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}
