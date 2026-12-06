import { useEffect } from 'react';

// Chama "carregar" quando a tela abre (e de novo se a função mudar).
// Roda logo depois da renderização, fora do corpo do efeito, para não encadear renderizações.
export function useCarregarAoAbrir(carregar: () => unknown) {
  useEffect(() => {
    const tarefa = setTimeout(() => {
      carregar();
    }, 0);
    return () => clearTimeout(tarefa);
  }, [carregar]);
}
