import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppLanguageService } from './app-language.service';

describe('AppLanguageService', () => {
  beforeEach(() => {
    localStorage.removeItem('dental-clinic-language');
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  afterEach(() => {
    localStorage.removeItem('dental-clinic-language');
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    TestBed.resetTestingModule();
  });

  it('translates interface text in French and Arabic', () => {
    const service = TestBed.inject(AppLanguageService);

    expect(service.translate('Appointments', 'fr')).toBe('Rendez-vous');
    expect(service.translate('Appointments', 'ar')).toBe('المواعيد');
    expect(service.translate('Assigned doctor', 'ar')).toBe('الطبيب المسؤول');
  });

  it('persists the language and enables RTL for Arabic', () => {
    const service = TestBed.inject(AppLanguageService);

    service.setLanguage('ar');

    expect(service.currentLanguage).toBe('ar');
    expect(localStorage.getItem('dental-clinic-language')).toBe('ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('returns to left-to-right layout for English and French', () => {
    const service = TestBed.inject(AppLanguageService);
    service.setLanguage('ar');

    service.setLanguage('fr');

    expect(document.documentElement.lang).toBe('fr');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('gives each wording a key the studio accepts, the same for the same wording', () => {
    const key = AppLanguageService.textKey('  Add   Client ');
    expect(key).toMatch(/^[a-z][a-z0-9-]{0,63}$/);
    expect(key).toBe(AppLanguageService.textKey('Add Client'));
    expect(key).not.toBe(AppLanguageService.textKey('Add client!'));
  });

  it("shows a cabinet's wording inside the workspace only", async () => {
    const service = TestBed.inject(AppLanguageService);
    const shell = document.createElement('div');
    shell.className = 'secretary-shell';
    shell.innerHTML = '<button> Add Client </button>';
    const outside = document.createElement('p');
    outside.textContent = 'Add Client';
    document.body.append(shell, outside);

    service.setCabinetTexts({ [AppLanguageService.textKey('Add Client')]: 'Nouveau patient' });

    expect(shell.textContent).toBe(' Nouveau patient ');
    expect(outside.textContent).toBe('Add Client');
    service.setCabinetTexts({});
    expect(shell.textContent).toBe(' Add Client ');
    shell.remove();
    outside.remove();
  });
});
