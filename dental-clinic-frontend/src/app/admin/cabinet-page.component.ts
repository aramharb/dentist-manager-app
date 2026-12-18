import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BrandingEditorComponent } from '../branding/branding-editor.component';
import { UserRole } from '../core/auth/session.service';
import { NotificationService } from '../core/notifications/notification.service';
import { InvitationLinkComponent } from '../shared/invitation-link/invitation-link.component';
import { AdminCabinetService, AdminUser, AdminUserService, Cabinet, Invitation } from './admin-user.service';

type Tab = 'details' | 'team' | 'identity' | 'screens';

const TABS: { id: Tab; label: string }[] = [
  { id: 'details', label: 'Details' },
  { id: 'team', label: 'Team & passwords' },
  { id: 'identity', label: 'Logo & identity' },
  { id: 'screens', label: 'Screens, texts & order' },
];

const SCREENS = [
  { id: 'doctor', name: 'Doctor workspace', text: 'Menu order, sidebar cards, titles, banner and figures.' },
  { id: 'secretaire', name: 'Secretary workspace', text: 'Menu order, sidebar cards, titles and banner.' },
  { id: 'client', name: 'Client Workspace', text: 'Public clinic page, photos, services and appointment links.' },
];

const ROLE_LABELS: Record<UserRole, string> = {
  doctor: 'Doctor',
  secretaire: 'Secretary',
  manager: 'Cabinet manager',
  admin: 'Admin',
};

const ROLE_ORDER: Record<UserRole, number> = { manager: 0, doctor: 1, secretaire: 2, admin: 3 };

/** Everything the admin can change about one cabinet, on its own page. */
@Component({
  selector: 'app-cabinet-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BrandingEditorComponent, InvitationLinkComponent],
  templateUrl: './cabinet-page.component.html',
  styleUrls: ['./admin.component.css', './cabinet-page.component.css'],
})
export class CabinetPageComponent implements OnInit {
  private readonly cabinetApi = inject(AdminCabinetService);
  private readonly users = inject(AdminUserService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly tabs = TABS;
  readonly screens = SCREENS;
  readonly roleLabels = ROLE_LABELS;
  readonly cabinetId = Number(this.route.snapshot.paramMap.get('id'));

  readonly tab = signal<Tab>('details');
  readonly cabinet = signal<Cabinet | null>(null);
  private readonly accounts = signal<AdminUser[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly invitation = signal<Invitation | null>(null);
  readonly replacingManager = signal(false);

  readonly members = computed(() =>
    [...this.accounts()].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.fullName.localeCompare(b.fullName)),
  );

  form = { name: '', code: '', address: '', phoneNumber: '', email: '' };
  manager = { fullName: '', username: '' };

  ngOnInit(): void {
    const requested = this.route.snapshot.queryParamMap.get('tab');
    this.tab.set(TABS.find((tab) => tab.id === requested)?.id ?? 'details');
    this.load(true);
  }

  pickTab(tab: Tab): void {
    // The identity editor saves contact details too: read them again so the details form is not stale.
    const reload = this.tab() === 'identity';
    this.tab.set(tab);
    this.error.set('');
    this.invitation.set(null);
    if (reload) this.load(true);
    void this.router.navigate([], { queryParams: { tab }, replaceUrl: true });
  }

  isEmpty(cabinet: Cabinet): boolean {
    const { doctors, secretaries, patients, appointments, treatments } = cabinet.stats;
    return doctors + secretaries + patients + appointments + treatments === 0;
  }

  saveDetails(): void {
    const cabinet = this.cabinet();
    if (!cabinet) return;
    const name = this.form.name.trim();
    const code = this.form.code.trim();
    if (!name) return this.error.set('Cabinet name is required.');
    if (!/^[a-zA-Z0-9_-]{2,40}$/.test(code)) {
      return this.error.set('Cabinet code must be 2-40 characters: letters, digits, dash or underscore.');
    }
    this.run(
      this.cabinetApi.update(cabinet.id, {
        name,
        code,
        address: this.form.address.trim() || null,
        phoneNumber: this.form.phoneNumber.trim() || null,
        email: this.form.email.trim() || null,
        active: cabinet.active,
      }),
      `${name} was updated.`,
    );
  }

  toggleActive(cabinet: Cabinet): void {
    const { name, code, address, phoneNumber, email, active } = cabinet;
    this.run(
      this.cabinetApi.update(cabinet.id, { name, code, address, phoneNumber, email, active: !active }),
      active ? `${name} was disabled. Its members can no longer sign in.` : `${name} was enabled.`,
    );
  }

  deleteCabinet(cabinet: Cabinet): void {
    if (typeof window !== 'undefined' && !window.confirm(`Delete the empty cabinet "${cabinet.name}"?`)) return;
    this.saving.set(true);
    this.cabinetApi.delete(cabinet.id).subscribe({
      next: () => {
        this.notify('Saved', `${cabinet.name} was deleted.`);
        void this.router.navigateByUrl('/admin');
      },
      error: (error: HttpErrorResponse) => this.fail(error),
    });
  }

  replaceManager(): void {
    const fullName = this.manager.fullName.trim();
    const username = this.manager.username.trim();
    if (!fullName) return this.error.set("The manager's full name is required.");
    if (!/^[a-zA-Z0-9._-]{3,80}$/.test(username)) {
      return this.error.set('Manager username must be 3-80 characters: letters, digits, dot, dash or underscore.');
    }
    this.error.set('');
    this.saving.set(true);
    this.cabinetApi.replaceManager(this.cabinetId, { fullName, username }).subscribe({
      next: (created) => {
        this.saving.set(false);
        this.replacingManager.set(false);
        this.manager = { fullName: '', username: '' };
        this.invitation.set(created.invitation);
        this.load();
      },
      error: (error: HttpErrorResponse) => this.fail(error),
    });
  }

  /** A fresh one-time link, where the person chooses a new password. */
  resetPassword(user: AdminUser): void {
    this.error.set('');
    this.saving.set(true);
    this.users.invite(user.id).subscribe({
      next: (invitation) => {
        this.saving.set(false);
        this.invitation.set(invitation);
        this.load();
      },
      error: (error: HttpErrorResponse) => this.fail(error),
    });
  }

  unlock(user: AdminUser): void {
    this.run(this.users.unlock(user.id), `${user.fullName} can sign in again.`);
  }

  toggleUser(user: AdminUser): void {
    const { username, fullName, role, cabinetId, active } = user;
    this.run(
      this.users.update(user.id, { username, fullName, role, cabinetId, active: !active }),
      active ? `${fullName} was deactivated.` : `${fullName} was reactivated.`,
    );
  }

  /** The details form is only refilled when asked, so typed but unsaved changes survive other actions. */
  private load(fillForm = false): void {
    this.cabinetApi.list().subscribe({
      next: (cabinets) => {
        const cabinet = cabinets.find((candidate) => candidate.id === this.cabinetId) ?? null;
        this.cabinet.set(cabinet);
        this.loading.set(false);
        if (cabinet && fillForm) {
          this.form = {
            name: cabinet.name,
            code: cabinet.code,
            address: cabinet.address ?? '',
            phoneNumber: cabinet.phoneNumber ?? '',
            email: cabinet.email ?? '',
          };
        }
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.fail(error);
      },
    });
    this.users.list(this.cabinetId).subscribe({
      next: (accounts) => this.accounts.set(accounts),
      error: (error: HttpErrorResponse) => this.fail(error),
    });
  }

  private run(request: import('rxjs').Observable<unknown>, success: string): void {
    this.error.set('');
    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.notify('Saved', success);
        this.load(this.tab() === 'details');
      },
      error: (error: HttpErrorResponse) => this.fail(error),
    });
  }

  private fail(error: HttpErrorResponse): void {
    this.saving.set(false);
    const messages = error.error?.messages;
    this.error.set(
      Array.isArray(messages) && messages.length
        ? messages.join(' ')
        : error.status === 0
          ? 'The server is unreachable.'
          : 'Something went wrong. Please try again.',
    );
  }

  private notify(title: string, message: string): void {
    this.notifications.show({ kind: 'system', title, message });
  }
}
