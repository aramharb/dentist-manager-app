import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { InterfaceLayout, InterfaceScreen } from '../../core/interface/interface.models';
import { RegistryScreen } from './studio-edits';

/** The draft, the live version, and which screens differ between them (liveVersion null: nothing published). */
export interface StudioState {
  draft: InterfaceLayout;
  revision: number;
  draftUpdatedAt: string | null;
  liveVersion: number | null;
  live: InterfaceLayout;
  changedScreens: InterfaceScreen[];
}

/**
 * Endpoints of the interface studio. The manager's cabinet comes from their login; the admin names
 * one with {@link useCabinet}.
 */
@Injectable({ providedIn: 'root' })
export class StudioApiService {
  private readonly http = inject(HttpClient);
  private base = '/api/manager/interface';

  useCabinet(cabinetId: number): void {
    this.base = `/api/admin/cabinets/${cabinetId}/interface`;
  }

  /** Puts the draft of these screens online. */
  publish(screens: InterfaceScreen[]): Observable<StudioState> {
    return this.http.post<StudioState>(`${this.base}/publish`, { screens, summary: null });
  }

  state(): Observable<StudioState> {
    return this.http.get<StudioState>(this.base);
  }

  registry(): Observable<RegistryScreen[]> {
    return this.http.get<RegistryScreen[]>(`${this.base}/registry`);
  }

  /** Saves the draft over the given revision; refused (409) when another window saved meanwhile. */
  saveDraft(revision: number, layout: InterfaceLayout): Observable<StudioState> {
    return this.http.put<StudioState>(`${this.base}/draft`, { revision, layout });
  }

  uploadImage(file: File): Observable<{ id: number }> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<{ id: number }>(`${this.base}/images`, body);
  }

  image(id: number): Observable<Blob> {
    return this.http.get(`${this.base}/images/${id}`, { responseType: 'blob' });
  }
}
