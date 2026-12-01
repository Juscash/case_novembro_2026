import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { criarQueryClient } from './query-client';
import { AuthProvider } from './sessao/AuthProvider';

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(criarQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
