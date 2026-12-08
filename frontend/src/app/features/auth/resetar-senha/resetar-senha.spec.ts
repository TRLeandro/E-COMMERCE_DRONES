import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth/AuthService';
import { ResetarSenha } from './resetar-senha';

describe('ResetarSenha', () => {
  const authService = {
    redefinirSenha: vi.fn(),
    solicitarRecuperacaoSenha: vi.fn(),
  };

  async function criar(queryParams: Record<string, string> = {}): Promise<ComponentFixture<ResetarSenha>> {
    await TestBed.configureTestingModule({
      imports: [ResetarSenha],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ResetarSenha);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  async function enviar(fixture: ComponentFixture<ResetarSenha>): Promise<void> {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    authService.redefinirSenha.mockReset();
    authService.solicitarRecuperacaoSenha.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('pré-preenche o e-mail e exibe contagem regressiva de 05:00 quando enviado=1', async () => {
    vi.useFakeTimers();
    const fixture = await criar({ email: 'piloto@example.com', enviado: '1' });

    expect(fixture.componentInstance.form.controls.email.value).toBe('piloto@example.com');
    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(status.textContent).toContain('piloto@example.com');
    expect(status.textContent).toContain('05:00');

    vi.advanceTimersByTime(5 * 60 * 1000);
    fixture.detectChanges();
    expect(status.textContent).toContain('O tempo de 5 minutos terminou.');
  });

  it('valida código de 6 dígitos, tamanho da senha e confirmação antes de chamar a API', async () => {
    const fixture = await criar({ email: 'piloto@example.com' });
    fixture.componentInstance.form.patchValue({
      token: '123',
      novaSenha: '12345',
      confirmarSenha: 'outra',
    });
    await enviar(fixture);

    expect(authService.redefinirSenha).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#token-erro').textContent).toContain('6 dígitos numéricos');
    expect(fixture.nativeElement.querySelector('#nova-senha-erro').textContent).toContain('pelo menos 6 caracteres');
    expect(fixture.nativeElement.querySelector('#confirmar-senha-erro').textContent).toContain('não conferem');
  });

  it('sanitiza caracteres não numéricos digitados ou colados no campo de código', async () => {
    const fixture = await criar();
    const input = fixture.nativeElement.querySelector('#token') as HTMLInputElement;
    input.value = '12a 34-5678';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(input.value).toBe('123456');
    expect(fixture.componentInstance.form.controls.token.value).toBe('123456');
  });

  it('redefine a senha e redireciona para o login com confirmação', async () => {
    authService.redefinirSenha.mockReturnValue(of(void 0));
    const fixture = await criar({ email: 'piloto@example.com' });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.form.setValue({
      email: 'piloto@example.com',
      token: '482910',
      novaSenha: 'novaSenha123',
      confirmarSenha: 'novaSenha123',
    });
    await enviar(fixture);

    expect(authService.redefinirSenha).toHaveBeenCalledWith({
      email: 'piloto@example.com',
      token: '482910',
      novaSenha: 'novaSenha123',
    });
    expect(navegar).toHaveBeenCalledWith(['/login'], {
      queryParams: { senhaRedefinida: '1' },
    });
  });

  it('mapeia erro RFC 7807 da API no campo de código e exibe alerta', async () => {
    authService.redefinirSenha.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              detail: 'Código inválido. Restam 4 tentativa(s).',
              errors: [{ field: 'token', message: 'Código inválido. Restam 4 tentativa(s).' }],
            },
          }),
      ),
    );
    const fixture = await criar({ email: 'piloto@example.com' });

    fixture.componentInstance.form.setValue({
      email: 'piloto@example.com',
      token: '000000',
      novaSenha: 'novaSenha123',
      confirmarSenha: 'novaSenha123',
    });
    await enviar(fixture);

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Restam 4 tentativa(s).');
    expect(fixture.nativeElement.querySelector('#token-erro').textContent).toContain('Restam 4 tentativa(s).');
  });

  it('permite reenviar o código, limpa o campo atual e reinicia a contagem de 05:00', async () => {
    vi.useFakeTimers();
    authService.solicitarRecuperacaoSenha.mockReturnValue(of(void 0));
    const fixture = await criar({ email: 'piloto@example.com' });
    fixture.componentInstance.form.controls.token.setValue('999999');

    const botaoReenviar = fixture.nativeElement.querySelector('button[type="button"]') as HTMLButtonElement;
    botaoReenviar.click();
    fixture.detectChanges();

    expect(authService.solicitarRecuperacaoSenha).toHaveBeenCalledWith({ email: 'piloto@example.com' });
    expect(fixture.componentInstance.form.controls.token.value).toBe('');
    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(status.textContent).toContain('novo código de 6 dígitos');
    expect(status.textContent).toContain('05:00');
  });

  it('bloqueia envio duplicado enquanto a redefinição está em andamento', async () => {
    const resposta = new Subject<void>();
    authService.redefinirSenha.mockReturnValue(resposta);
    const fixture = await criar({ email: 'piloto@example.com' });

    fixture.componentInstance.form.setValue({
      email: 'piloto@example.com',
      token: '482910',
      novaSenha: 'novaSenha123',
      confirmarSenha: 'novaSenha123',
    });
    await enviar(fixture);
    await enviar(fixture);

    expect(authService.redefinirSenha).toHaveBeenCalledTimes(1);
    const botao = fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(botao.textContent).toContain('Redefinindo senha');
  });

  it('isola aria-live="off" no contador regressivo enquanto anuncia aviso e expiração', async () => {
    vi.useFakeTimers();
    const fixture = await criar({ email: 'piloto@example.com', enviado: '1' });

    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(status.getAttribute('aria-live')).toBe('off');
    const politeBlocks = status.querySelectorAll('[aria-live="polite"]');
    expect(politeBlocks.length).toBeGreaterThanOrEqual(1);
    const countdownP = Array.from(status.querySelectorAll('p')).find((p) => p.textContent?.includes('Expira em'));
    expect(countdownP?.getAttribute('aria-live')).toBe('off');
  });

  it('permite exibir e ocultar nova senha e confirmação pelos toggles acessíveis', async () => {
    const fixture = await criar({ email: 'piloto@example.com' });

    const inputNova = fixture.nativeElement.querySelector('#novaSenha') as HTMLInputElement;
    const inputConfirmar = fixture.nativeElement.querySelector('#confirmarSenha') as HTMLInputElement;
    const toggleNova = fixture.nativeElement.querySelector('button[aria-label="Mostrar nova senha"]') as HTMLButtonElement;
    const toggleConfirmar = fixture.nativeElement.querySelector('button[aria-label="Mostrar confirmação de senha"]') as HTMLButtonElement;

    expect(inputNova.type).toBe('password');
    expect(inputConfirmar.type).toBe('password');

    toggleNova.click();
    toggleConfirmar.click();
    fixture.detectChanges();

    expect(inputNova.type).toBe('text');
    expect(inputConfirmar.type).toBe('text');
    expect(toggleNova.getAttribute('aria-pressed')).toBe('true');
    expect(toggleConfirmar.getAttribute('aria-pressed')).toBe('true');
  });
});
