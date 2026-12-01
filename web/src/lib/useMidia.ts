import { useCallback, useSyncExternalStore } from 'react';

export function useMidia(consulta: string): boolean {
  const inscrever = useCallback(
    (avisar: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {};
      const midia = window.matchMedia(consulta);
      midia.addEventListener('change', avisar);
      return () => midia.removeEventListener('change', avisar);
    },
    [consulta],
  );
  return useSyncExternalStore(inscrever, () =>
    typeof window.matchMedia === 'function'
      ? window.matchMedia(consulta).matches
      : false,
  );
}

export const CONSULTA_MOVEL = '(max-width: 767.98px)';
export const CONSULTA_SEM_FOTO = '(max-width: 1023.98px)';
export const CONSULTA_CALENDARIO_ESTREITO = '(max-width: 639.98px)';
