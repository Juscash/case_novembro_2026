import type { CSSProperties, ReactNode } from 'react';
import { fotoLogin, logoJuscashClaro } from '../../assets';

interface AuthLayoutProps {
  rotulo: string;
  children: ReactNode;
}

export function AuthLayout({ rotulo, children }: AuthLayoutProps) {
  return (
    <main aria-label={rotulo} className="flex min-h-screen bg-page">
      <div className="flex min-w-0 flex-[0_1_714px] py-[21px] pl-[29px]">
        <div
          className="relative isolate flex w-full max-w-auth-foto-w flex-col overflow-hidden rounded-3xl bg-cover bg-center p-8"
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
            <div
              role="img"
              aria-label="JusCash"
              className="aspect-(--logo-proporcao) w-[199px] bg-no-repeat"
              style={{
                backgroundImage: `url(${logoJuscashClaro})`,
                backgroundSize: 'var(--logo-bg-size)',
                backgroundPosition: 'var(--logo-bg-position)',
              }}
            />
            <p className="text-body-2 text-text-light">
              Antecipe honorários advocatícios com a JusCash
            </p>
          </div>
        </div>
      </div>

      <div className="flex min-w-[652px] flex-1 flex-col items-center justify-center gap-12 px-24">
        <div className="w-auth-card rounded-xl bg-surface p-6 shadow-xs ring-1 ring-border">
          {children}
        </div>
        <p className="w-auth-card text-center text-body-2 text-text-soft">
          © 2026 • Juscash Administração de Pagamentos e Recebimentos SA
        </p>
      </div>
    </main>
  );
}
