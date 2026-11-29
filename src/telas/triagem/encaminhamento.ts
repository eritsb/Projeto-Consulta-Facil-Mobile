import { router } from 'expo-router';

import { listarEspecialidades } from '../../servicos/catalogo';
import { normalizarTexto } from './utilidades';

export function abrirEspecialidades(): void {
  router.push({
    pathname: '/(app)/agendamento/especialidade',
    params: { reiniciar: '1' },
  });
}

export async function irParaAtendimentoPorNome(
  nome: string | null | undefined,
  token?: string | null,
): Promise<boolean> {
  const alvo = normalizarTexto(nome ?? '');

  if (!alvo) {
    abrirEspecialidades();
    return false;
  }

  const especialidades = await listarEspecialidades(undefined, token);
  const encontrada = especialidades.find(
    (especialidade) => especialidade.ativo && normalizarTexto(especialidade.nome) === alvo,
  );

  const id = encontrada ? Number(encontrada.id_especialidade) : Number.NaN;

  if (encontrada && Number.isFinite(id)) {
    router.push({
      pathname: '/(app)/agendamento/clinica',
      params: {
        especialidadeId: String(id),
        especialidadeNome: encontrada.nome,
        reiniciar: '1',
      },
    });
    return true;
  }

  abrirEspecialidades();
  return false;
}
