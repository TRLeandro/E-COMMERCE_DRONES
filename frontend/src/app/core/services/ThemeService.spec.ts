import { TestBed } from '@angular/core/testing';
import { ThemeService } from './ThemeService';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.removeItem('skyline.theme');
    delete document.documentElement.dataset['theme'];
    document.documentElement.classList.remove('dark');
  });

  it('defaults to light when no preference is stored and matchMedia is false', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false } as MediaQueryList);
    try {
      TestBed.configureTestingModule({});
      const service = TestBed.inject(ThemeService);

      expect(service.theme()).toBe('light');
      expect(service.isDark()).toBe(false);
      expect(document.documentElement.dataset['theme']).toBe('light');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('respects OS dark preference on first visit when matchMedia matches dark', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: true } as MediaQueryList);
    try {
      TestBed.configureTestingModule({});
      const service = TestBed.inject(ThemeService);

      expect(service.theme()).toBe('dark');
      expect(service.isDark()).toBe(true);
      expect(document.documentElement.dataset['theme']).toBe('dark');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('toggles theme, updates DOM attributes and persists in localStorage', () => {
    localStorage.setItem('skyline.theme', 'light');
    TestBed.configureTestingModule({});
    const service = TestBed.inject(ThemeService);

    expect(service.theme()).toBe('light');

    service.toggle();

    expect(service.theme()).toBe('dark');
    expect(service.isDark()).toBe(true);
    expect(localStorage.getItem('skyline.theme')).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    service.toggle();

    expect(service.theme()).toBe('light');
    expect(localStorage.getItem('skyline.theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
