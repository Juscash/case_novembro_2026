import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker, type DateRange } from 'react-day-picker';
import { ptBR } from 'react-day-picker/locale';
import { CONSULTA_CALENDARIO_ESTREITO, useMidia } from '../../lib/useMidia';

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const DIAS_DA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];

const SETA =
  'absolute top-0 z-10 flex size-control-sm cursor-pointer items-center justify-center rounded-xl border border-border text-text outline-none hover:bg-neutral-100 focus-visible:shadow-focus';

export function Calendario({
  selecionado,
  mesInicial,
  aoClicarDia,
}: {
  selecionado: DateRange | undefined;
  mesInicial: Date;
  aoClicarDia: (dia: Date) => void;
}) {
  const estreito = useMidia(CONSULTA_CALENDARIO_ESTREITO);
  return (
    <DayPicker
      key={estreito ? 'um-mes' : 'dois-meses'}
      mode="range"
      selected={selecionado}
      onDayClick={aoClicarDia}
      onSelect={() => {}}
      numberOfMonths={estreito ? 1 : 2}
      defaultMonth={
        estreito
          ? new Date(mesInicial.getFullYear(), mesInicial.getMonth() + 1, 1)
          : mesInicial
      }
      navLayout="around"
      showOutsideDays
      locale={ptBR}
      autoFocus
      formatters={{
        formatCaption: (mes) => `${MESES[mes.getMonth()]} ${mes.getFullYear()}`,
        formatWeekdayName: (dia) => DIAS_DA_SEMANA[dia.getDay()],
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeft className="size-4" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-4" aria-hidden="true" />
          ),
      }}
      classNames={{
        root: 'text-body-2 text-text',
        months: 'flex gap-4',
        month: 'group/mes relative flex flex-col gap-4',
        month_caption:
          'flex h-8 items-center justify-center group-first/mes:-mr-2 group-first/mes:pl-8 group-last/mes:-ml-2 group-last/mes:pr-8',
        caption_label: 'text-body-2',
        button_previous: `${SETA} left-0`,
        button_next: `${SETA} right-0`,
        month_grid: 'border-collapse',
        weekdays: 'mb-px flex',
        weekday:
          'flex size-8 items-center justify-center text-caption text-text-soft font-normal',
        weeks: 'flex flex-col gap-px',
        week: 'flex',
        day: 'size-8 p-0 text-center',
        day_button:
          'flex size-8 cursor-pointer items-center justify-center rounded-[5px] outline-none focus-visible:shadow-focus',
        selected: '',
        range_start:
          'not-[.fora]:rounded-l-[5px] not-[.fora]:bg-calendar-selected not-[.fora]:text-text-light',
        range_end:
          'not-[.fora]:rounded-r-[5px] not-[.fora]:bg-calendar-selected not-[.fora]:text-text-light',
        range_middle: 'not-[.fora]:bg-calendar-range',
        outside: 'fora text-text-disabled',
        today: '',
        disabled: 'text-text-disabled',
        hidden: 'invisible',
        focused: '',
      }}
    />
  );
}
