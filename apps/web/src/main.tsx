import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/overpass';
import './styles/app.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { listenForPush } from './lib/notify';
import { startCheckinSync } from './lib/offline';
import { SessionProvider } from './lib/session';
import { applyTextSize, readTextSize } from './lib/textSize';

applyTextSize(readTextSize());

const queryClient = new QueryClient({
  // offlineFirst: sem sinal a busca roda mesmo assim e cai na cópia guardada (lib/offline).
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true, networkMode: 'offlineFirst' } }
});
listenForPush(queryClient);
startCheckinSync(queryClient);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>
);
