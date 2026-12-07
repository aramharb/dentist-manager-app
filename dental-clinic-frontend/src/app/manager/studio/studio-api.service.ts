import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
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

/** Manager endpoints of the interface studio; the cabinet always comes from the manager's login. */
@Injectable({ providedIn: 'root' })
export class StudioApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/manager/interface';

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

  uploadImage(file: File): Observable<{ id: number; contentType: string }> {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<{ id: number; contentType: string }>(`${this.base}/images`, data);
  }

  /** A studio photo as a local address the page (and its preview frame) can show. */
  imageUrl(id: number): Observable<string> {
    return this.http.get(`${this.base}/images/${id}`, { responseType: 'blob' }).pipe(map((blob) => URL.createObjectURL(blob)));
  }
}
