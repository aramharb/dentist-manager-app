import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SessionService, SessionUser } from '../auth/session.service';
import { CabinetThemeService } from '../theme/cabinet-theme.service';
import { PublishedInterface, defaultLayout } from './interface.models';
import { WorkspaceInterfaceService } from './workspace-interface.service';

describe('WorkspaceInterfaceService', () => {
  const doctor: SessionUser = {
    id: 3,
    username: 'doc',
    fullName: 'Dr. Lina Merabet',
    role: 'doctor',
    active: true,
    permissions: [],
    cabinetId: 1,
  };
  let http: HttpTestingController;
  let service: WorkspaceInterfaceService;
  let accent: jasmine.Spy;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
    TestBed.inject(SessionService).establish(doctor, 'token');
    accent = spyOn(TestBed.inject(CabinetThemeService), 'setAccentOverride');
    service = TestBed.inject(WorkspaceInterfaceService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('uses the app defaults until a layout arrives', () => {
    service.load('doctor');
    http.expectOne('/api/interface/me');

    expect(service.layout()).toEqual(defaultLayout('doctor'));
    expect(service.text('title')).toBe('Clinical command center');
    expect(service.isCustom('title')).toBeFalse();
  });

  it('applies the published layout once per user', () => {
    const layout = defaultLayout('doctor');
    layout.texts = { title: 'Cabinet du Dr Merabet' };
    layout.accent = '#0E7C86';
    layout.nav = [...layout.nav].reverse();
    const published: PublishedInterface = { version: 4, screen: 'doctor', layout };

    service.load('doctor');
    http.expectOne('/api/interface/me').flush(published);
    service.load('doctor');
    http.expectNone('/api/interface/me');

    expect(service.text('title')).toBe('Cabinet du Dr Merabet');
    expect(service.isCustom('title')).toBeTrue();
    expect(service.nav([{ id: 'dashboard' }, { id: 'materials' }]).map((item) => item.id)).toEqual(['materials', 'dashboard']);
    expect(accent).toHaveBeenCalledWith('#0E7C86');
  });

  it('keeps the default look when the layout cannot be read', () => {
    service.load('doctor');
    http.expectOne('/api/interface/me').flush('down', { status: 500, statusText: 'Server Error' });

    expect(service.layout()).toEqual(defaultLayout('doctor'));
  });
});
