import { Eye, EyeOff } from 'lucide-react';
import { useRef, useState, type ComponentProps } from 'react';
import { Input } from './Input';

type PasswordInputProps = Omit<ComponentProps<'input'>, 'type' | 'ref'>;

export function PasswordInput({
  className = '',
  ...props
}: PasswordInputProps) {
  const [visivel, setVisivel] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  function alternar() {
    setVisivel((atual) => !atual);
    campo.current?.focus();
  }

  const Icone = visivel ? EyeOff : Eye;

  return (
    <div className="relative">
      <Input
        {...props}
        ref={campo}
        type={visivel ? 'text' : 'password'}
        className={`pr-10 ${className}`}
      />
      <button
        type="button"
        aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
        onMouseDown={(evento) => evento.preventDefault()}
        onClick={alternar}
        disabled={props.disabled}
        className="absolute top-1/2 right-3 flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-text outline-none focus-visible:shadow-focus disabled:cursor-not-allowed disabled:text-text-disabled"
      >
        <Icone className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
