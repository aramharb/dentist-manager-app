import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { CabinetBranding, ClientApiService, cabinetImageUrl } from './api/client-api.service';

@Component({
  selector: 'app-clinic-directory',
  imports: [RouterLink],
  templateUrl: './clinic-directory.component.html',
  styleUrl: './clinic-directory.component.css',
})
export class ClinicDirectoryComponent implements OnInit {
  private readonly api = inject(ClientApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly cabinets = signal<CabinetBranding[]>([]);
  readonly query = signal('');
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly visible = computed(() => {
    const search = this.query().trim().toLocaleLowerCase('fr');
    return this.cabinets().filter((cabinet) =>
      [cabinet.name, cabinet.ownerName, cabinet.address, cabinet.tagline].some(
        (field) => field?.toLocaleLowerCase('fr').includes(search),
      ),
    );
  });
  readonly imageUrl = cabinetImageUrl;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.cabinets().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (cabinets) => {
        this.cabinets.set(cabinets);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
