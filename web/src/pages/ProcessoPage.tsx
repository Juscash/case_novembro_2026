import { useParams } from 'react-router';

export function ProcessoPage() {
  const { numero } = useParams();
  return <main aria-label="Processo" data-numero={numero} />;
}
