import { CircleAlert, Search, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

function Layout({
  icone: Icone,
  titulo,
  descricao,
  papel,
  children,
}: {
  icone: LucideIcon;
  titulo: string;
  descricao?: string;
  papel: 'status' | 'alert';
  children?: ReactNode;
}) {
  return (
    <div role={papel} className="flex flex-col items-center gap-4">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-text">
        <Icone className="size-6" aria-hidden="true" />
      </span>
      <div className="flex w-[314px] flex-col items-center gap-2 text-center text-body-2">
        <p className="font-bold text-text">{titulo}</p>
        {descricao && <p className="text-text-soft">{descricao}</p>}
        {children}
      </div>
    </div>
  );
}

export function EstadoVazio() {
  return (
    <Layout
      icone={Search}
      papel="status"
      titulo="Nenhuma comunicação encontrada"
      descricao="Não encontramos resultados para os filtros aplicados. Tente ajustar os critérios de busca."
    />
  );
}

export function EstadoErro({
  aoTentarNovamente,
}: {
  aoTentarNovamente: () => void;
}) {
  return (
    <Layout
      icone={CircleAlert}
      papel="alert"
      titulo="Não foi possível carregar as comunicações."
    >
      <button
        type="button"
        onClick={aoTentarNovamente}
        className="inline-flex h-control-sm cursor-pointer items-center justify-center rounded-xl border border-border px-3 py-1 text-body-2 text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus"
      >
        Tentar novamente
      </button>
    </Layout>
  );
}
