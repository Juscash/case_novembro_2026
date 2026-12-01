function Linha({ className }: { className: string }) {
  return (
    <span className={`block h-4 rounded-xl bg-neutral-100 ${className}`} />
  );
}

const CARTAO = '-m-px rounded-xl border border-border bg-surface p-6 shadow-xs';

function Bloco() {
  return (
    <div className="flex flex-col gap-2">
      <Linha className="w-[260px]" />
      <Linha className="w-full" />
    </div>
  );
}

export function SkeletonLista({ completo = true }: { completo?: boolean }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando comunicações"
      className="flex flex-col gap-4"
    >
      {completo && (
        <>
          <div className={`flex flex-col gap-2 ${CARTAO}`}>
            <Linha className="w-[260px]" />
            <Linha className="w-[616px] max-w-full" />
          </div>
          <div className={`flex gap-4 ${CARTAO}`}>
            <Linha className="w-[922px] min-w-0 shrink" />
            <Linha className="w-[260px] shrink-0" />
          </div>
        </>
      )}
      {[0, 1].map((i) => (
        <div key={i} className={`flex flex-col gap-2 ${CARTAO}`}>
          <div className="grid grid-cols-2">
            <div className="flex flex-col gap-2">
              <Linha className="w-[260px]" />
              <Linha className="w-full" />
            </div>
            <div className="flex flex-col items-end gap-2">
              <Linha className="w-[160px]" />
              <Linha className="w-[207px]" />
            </div>
          </div>
          <Bloco />
          <Bloco />
          <Bloco />
        </div>
      ))}
    </div>
  );
}
