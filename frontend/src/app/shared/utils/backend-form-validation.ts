import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

export const BACKEND_PATTERNS = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  loginAlfabetico: /^[\p{L}]+$/u,
  cpf: /^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/,
  telefone: /^\(?\d{2}\)?\s?9?\d{4}-?\d{4}$/,
  cnpj: /^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$/,
  cep: /^\d{5}-?\d{3}$/,
  uf: /^[A-Za-z]{2}$/,
  nomeCompleto: /^[\p{L} ]{2,100}$/u,
  nomeDrone: /^[\p{L}\p{N}\s._-]{3,100}$/u,
  nomeMarca: /^[\p{L}\p{N}\s._-]{2,50}$/u,
  nomeModelo: /^[\p{L}\p{N}\s._+\/-]{2,50}$/u,
  nomeFornecedor: /^[\p{L}0-9\s._-]{2,100}$/u,
  resolucaoCamera: /^[\p{L}\p{N}\s._-]{2,50}$/u,
  fpsCamera: /^[\p{L}\p{N}\s._-]{2,20}$/u,
  duracaoBateria: /^[\p{L}\p{N}\s._-]{2,50}$/u,
  frequenciaWifi: /^[\p{L}\p{N}\s._-]{2,50}$/u,
  rua: /^[\p{L}0-9\s.,º°#/-]{2,100}$/u,
  bairro: /^[\p{L}0-9\s.,/-]{2,80}$/u,
  cidade: /^[\p{L}\s.'-]{2,80}$/u,
  codigoCupom: /^[A-Za-z0-9_-]+$/,
} as const;

export const backendFormValidators = {
  email: Validators.compose([
    Validators.email,
    Validators.pattern(BACKEND_PATTERNS.email),
  ]) as ValidatorFn,
  loginAlfabetico: Validators.pattern(BACKEND_PATTERNS.loginAlfabetico),
  cpf: Validators.pattern(BACKEND_PATTERNS.cpf),
  telefone: Validators.pattern(BACKEND_PATTERNS.telefone),
  cnpj: Validators.pattern(BACKEND_PATTERNS.cnpj),
  cep: Validators.pattern(BACKEND_PATTERNS.cep),
  uf: Validators.pattern(BACKEND_PATTERNS.uf),
  nomeCompleto: Validators.pattern(BACKEND_PATTERNS.nomeCompleto),
  nomeDrone: Validators.pattern(BACKEND_PATTERNS.nomeDrone),
  nomeMarca: Validators.pattern(BACKEND_PATTERNS.nomeMarca),
  nomeModelo: Validators.pattern(BACKEND_PATTERNS.nomeModelo),
  nomeFornecedor: Validators.pattern(BACKEND_PATTERNS.nomeFornecedor),
  resolucaoCamera: Validators.pattern(BACKEND_PATTERNS.resolucaoCamera),
  fpsCamera: Validators.pattern(BACKEND_PATTERNS.fpsCamera),
  duracaoBateria: Validators.pattern(BACKEND_PATTERNS.duracaoBateria),
  frequenciaWifi: Validators.pattern(BACKEND_PATTERNS.frequenciaWifi),
  rua: Validators.pattern(BACKEND_PATTERNS.rua),
  bairro: Validators.pattern(BACKEND_PATTERNS.bairro),
  cidade: Validators.pattern(BACKEND_PATTERNS.cidade),
  codigoCupom: Validators.pattern(BACKEND_PATTERNS.codigoCupom),
} as const;

export function positivo(control: AbstractControl): ValidationErrors | null {
  const valor = control.value;
  if (valor === null || valor === '' || valor === undefined) {
    return null;
  }
  return typeof valor === 'number' && Number.isFinite(valor) && valor > 0
    ? null
    : { positivo: true };
}

export function inteiro(control: AbstractControl): ValidationErrors | null {
  const valor = control.value;
  if (valor === null || valor === '' || valor === undefined) {
    return null;
  }
  return typeof valor === 'number' && Number.isInteger(valor)
    ? null
    : { inteiro: true };
}
