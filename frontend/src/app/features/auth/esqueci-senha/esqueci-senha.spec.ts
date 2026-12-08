import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth/AuthService';
import { EsqueciSenha } from './esqueci-senha';

describe('EsqueciSenha', () => {
  const authService = {
    solicitarRecuperacaoSenha: vi.fn(),
  };

  async function criar(): Promise<ComponentFixture<EsqueciSenha>> {
    await TestBed.configureTestingModule({
      imports: [EsqueciSenha],
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }],
    }).compileComponents();
    const fixture = TestBed.createComponent(EsqueciSenha);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  async function enviar(fixture: ComponentFixture<EsqueciSenha>): Promise<void> {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    authService.solicitarRecuperacaoSenha.mockReset();
  });

  it('valida e-mail obrigatório e formato inválido sem chamar a API', async () => {
    const fixture = await criar();
    await enviar(fixture);

    expect(authService.solicitarRecuperacaoSenha).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#email-erro').textContent).toContain('Informe seu e-mail.');

    fixture.componentInstance.form.controls.email.setValue('email-invalido');
    await enviar(fixture);

    expect(authService.solicitarRecuperacaoSenha).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#email-erro').textContent).toContain('Informe um e-mail válido.');
  });

  it('envia o código e navega para /resetar-senha com o e-mail informado', async () => {
    authService.solicitarRecuperacaoSenha.mockReturnValue(of(void 0));
    const fixture = await criar();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.form.setValue({ email: '  piloto@example.com  ' });
    await enviar(fixture);

    expect(authService.solicitarRecuperacaoSenha).toHaveBeenCalledWith({ email: 'piloto@example.com' });
    expect(navegar).toHaveBeenCalledWith(['/resetar-senha'], {
      queryParams: { email: 'piloto@example.com', enviado: '1' },
    });
  });

  it('exibe erro RFC 7807 no campo e no alerta quando o e-mail não está cadastrado', async () => {
    authService.solicitarRecuperacaoSenha.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              detail: 'Email não encontrado',
              errors: [{ field: 'email', message: 'Email não encontrado' }],
            },
          }),
      ),
    );
    const fixture = await criar();
    fixture.componentInstance.form.setValue({ email: 'inexistente@example.com' });
    await enviar(fixture);

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Email não encontrado');
    expect(fixture.nativeElement.querySelector('#email-erro').textContent).toContain('Email não encontrado');
  });

  it('bloqueia envio duplicado enquanto a requisição está em andamento', async () => {
    const resposta = new Subject<void>();
    authService.solicitarRecuperacaoSenha.mockReturnValue(resposta);
    const fixture = await criar();

    fixture.componentInstance.form.setValue({ email: 'piloto@example.com' });
    await enviar(fixture);
    await enviar(fixture);

    expect(authService.solicitarRecuperacaoSenha).toHaveBeenCalledTimes(1);
    const botao = fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(botao.textContent).toContain('Enviando código');
  });
});
