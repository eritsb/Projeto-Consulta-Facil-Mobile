// Autenticação (/api-docs):
//   POST /auth/login    corpo: { email, senha }, único para PACIENTE, PROFISSIONAL e ADMIN.
//   GET  /auth/perfil   dados do usuário autenticado (Bearer JWT).
// Resposta do login: { mensagem, token, usuario: { id, nome, email, perfil } } (token válido por 8 horas).
// Erros: 400 campos ausentes, 401 credenciais inválidas, 403 conta inativa, 409 e-mail em mais de um perfil.

import { API_URL } from './config';
import { semAcento, type Bruto } from './http';

export const PERFIS = {
  PACIENTE: 'paciente',
  PROFISSIONAL: 'profissional',
  ADMIN: 'admin',
} as const;

export type Perfil = (typeof PERFIS)[keyof typeof PERFIS];

export type Usuario = Bruto & {
  perfil: Perfil;
  token: string | null;
  nome?: string;
  email?: string;
};

// Aceita variações comuns de nome/valor vindas do back-end
function normalizarPerfil(valor: unknown): Perfil | null {
  const texto = semAcento(valor);
  if (texto.includes('pacient')) return PERFIS.PACIENTE;
  if (texto.includes('profission') || texto.includes('medic')) return PERFIS.PROFISSIONAL;
  if (texto.includes('admin')) return PERFIS.ADMIN;
  return null;
}

async function mensagemDoErro(resposta: Response): Promise<string | null> {
  try {
    const corpo = await resposta.json();
    return typeof corpo?.erro === 'string' && corpo.erro.length <= 200 ? corpo.erro : null;
  } catch {
    return null;
  }
}

async function lerJson(resposta: Response): Promise<Bruto> {
  try {
    return (await resposta.json()) as Bruto;
  } catch {
    return {};
  }
}

export async function realizarLogin(email: string, senha: string): Promise<Usuario> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), senha }),
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor.');
  }

  if (resposta.status === 400) throw new Error('Informe e-mail e senha.');
  if (resposta.status === 401) throw new Error('E-mail ou senha incorretos.');
  if (resposta.status === 403) throw new Error('Esta conta está inativa.');
  if (resposta.status === 409) {
    throw new Error(
      (await mensagemDoErro(resposta)) ??
        'Este e-mail está ligado a mais de um perfil. Fale com o administrador.',
    );
  }
  if (!resposta.ok) throw new Error('Erro ao entrar. Tente novamente em instantes.');

  const dados = await lerJson(resposta);
  const token: string | null = dados.token ?? dados.accessToken ?? dados.access_token ?? dados.jwt ?? null;
  const usuarioLogin: Bruto = dados.usuario ?? dados.user ?? dados;
  let perfil = normalizarPerfil(
    usuarioLogin.perfil ?? usuarioLogin.tipo ?? usuarioLogin.role ?? dados.perfil ?? dados.tipo ?? dados.role,
  );
  let usuario: Bruto = usuarioLogin;

  // Perfil não veio na resposta do login: pergunta ao back-end quem é o usuário
  if (!perfil && token) {
    try {
      const respostaPerfil = await fetch(`${API_URL}/auth/perfil`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (respostaPerfil.ok) {
        const dadosPerfil = await lerJson(respostaPerfil);
        usuario = dadosPerfil.usuario ?? dadosPerfil;
        perfil = normalizarPerfil(
          usuario.perfil ?? dadosPerfil.perfil ?? dadosPerfil.tipo ?? dadosPerfil.role,
        );
      }
    } catch {
      // cai no erro abaixo
    }
  }

  if (!perfil) {
    throw new Error('Não foi possível identificar o tipo da sua conta.');
  }

  const { token: _ignorado, ...resto } = usuario;
  return { ...resto, perfil, token };
}

// POST /recuperar-senha { email }. A rota ainda não existe no back end (responde 404).
export async function pedirRecuperacaoSenha(email: string): Promise<void> {
  let resposta: Response;
  try {
    resposta = await fetch(`${API_URL}/recuperar-senha`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim() }),
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.');
  }

  if (!resposta.ok) {
    throw new Error(
      resposta.status === 404
        ? 'A recuperação de senha por e-mail ainda não está disponível. Procure a unidade de saúde para redefinir seu acesso.'
        : 'Não foi possível enviar o link agora. Tente novamente em instantes.',
    );
  }
}

// Lê o "payload" do JWT (sem validar assinatura: é só para descobrir ids e validade)
export function lerPayloadDoToken(token: string | null | undefined): Bruto {
  try {
    const parte = String(token).split('.')[1];
    const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
    const completo = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(globalThis.atob(completo)) as Bruto;
  } catch {
    return {};
  }
}

// true se o token já passou da validade (8 horas)
export function tokenExpirado(token: string | null | undefined): boolean {
  const exp = Number(lerPayloadDoToken(token).exp);
  return Number.isFinite(exp) && exp > 0 && exp * 1000 <= Date.now();
}
