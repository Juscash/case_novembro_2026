import type { CSSProperties, ReactNode } from 'react';
import { fotoLogin, logoJuscash, logoJuscashClaro } from '../../assets';
import { CONSULTA_SEM_FOTO, useMidia } from '../../lib/useMidia';

interface AuthLayoutProps {
  rotulo: string;
  children: ReactNode;
}

function Logo({ src, className }: { src: string; className: string }) {
  return (
    <div
      role="img"
      aria-label="JusCash"
      className={`aspect-(--logo-proporcao) bg-no-repeat ${className}`}
      style={{
        backgroundImage: `url(${src})`,
        backgroundSize: 'var(--logo-bg-size)',
        backgroundPosition: 'var(--logo-bg-position)',
      }}
    />
  );
}

const SLOGAN = 'Antecipe honorários advocatícios com a JusCash';

export function AuthLayout({ rotulo, children }: AuthLayoutProps) {
  const semFoto = useMidia(CONSULTA_SEM_FOTO);
  return (
    <main
      aria-label={rotulo}
      className="flex min-h-screen flex-col justify-center bg-page m:flex-row"
    >
      {semFoto && (
        <div className="flex flex-col items-center gap-4 p-8">
          <Logo src={logoJuscash} className="w-[199px]" />
          <p className="text-center text-body-2 text-text">{SLOGAN}</p>
        </div>
      )}

      {!semFoto && (
        <div className="flex min-w-0 m:flex-1 m:py-6 m:pl-6 l:flex-[0_1_714px] l:py-[21px] l:pl-[29px] xl:flex-1 xl:py-6 xl:pl-6">
          <div
            className="relative isolate flex w-full flex-col overflow-hidden rounded-3xl bg-cover bg-center p-8 l:max-w-auth-foto-w xl:max-w-none"
            style={{ backgroundImage: `url(${fotoLogin})` }}
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10"
              style={{
                backgroundColor: 'var(--foto-overlay-cor)',
                mixBlendMode:
                  'var(--foto-overlay-mistura)' as CSSProperties['mixBlendMode'],
              }}
            />
            <div className="flex flex-col gap-4">
              <Logo src={logoJuscashClaro} className="w-[199px]" />
              <p className="text-body-2 text-text-light">{SLOGAN}</p>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col items-center justify-center gap-12 px-6 m:w-[495px] m:shrink-0 l:w-auto l:min-w-[652px] l:flex-1 l:px-24 xl:w-[904px] xl:flex-none">
        <div className="w-full rounded-xl bg-surface p-6 shadow-xs ring-1 ring-border l:w-auth-card">
          {children}
        </div>
        <p className="w-full text-center text-body-2 text-text-soft l:w-auth-card">
          © 2026 • Juscash Administração de Pagamentos e Recebimentos SA
        </p>
      </div>
    </main>
  );
}
