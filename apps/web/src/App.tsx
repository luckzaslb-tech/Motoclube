import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Tour } from './components/Tour';
import { Loading, TabBar } from './components/ui';
import { useSession } from './lib/session';
import { Clube } from './screens/Clube';
import { Conquistas } from './screens/Conquistas';
import { Convite } from './screens/Convite';
import { CriarRole, EditarRole } from './screens/CriarRole';
import { DetalheRole } from './screens/DetalheRole';
import { Entrada } from './screens/Entrada';
import { Familia } from './screens/Familia';
import { Feed } from './screens/Feed';
import { Garagem } from './screens/Garagem';
import { Login } from './screens/Login';
import { Membros } from './screens/Membros';
import { NovaSenha } from './screens/NovaSenha';
import { Painel } from './screens/Painel';
import { Caixa } from './screens/Caixa';
import { Perfil } from './screens/Perfil';
import { PerfilEditar } from './screens/PerfilEditar';
import { Roles } from './screens/Roles';
import { SemClube } from './screens/SemClube';

/** Início: decide para onde cada pessoa vai. */
function Home() {
  const s = useSession();
  if (!s.ready) return <Loading />;
  if (!s.session) return <Navigate to="/boas-vindas" replace />;
  if (s.club) return <Navigate to="/clube" replace />;
  // Sem clube (ou esperando aprovação) já dá para usar a garagem e o perfil.
  return <Navigate to="/inicio" replace />;
}

/** Telas de dentro do clube: precisa de conta e de clube ativo. */
function ClubGuard({ children }: { children?: ReactNode }) {
  const s = useSession();
  const loc = useLocation();
  if (!s.ready) return <Loading />;
  if (!s.session) return <Navigate to={`/entrar?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!s.club) return <Navigate to="/" replace />;
  return <>{children ?? <Outlet />}</>;
}

function Tabs() {
  const { club } = useSession();
  return (
    <>
      <Outlet />
      <TabBar />
      {club && <Tour />}
    </>
  );
}

/** Telas pessoais (garagem, perfil): basta ter conta, com ou sem clube. */
function AccountGuard({ children }: { children?: ReactNode }) {
  const s = useSession();
  const loc = useLocation();
  if (!s.ready) return <Loading />;
  if (!s.session) return <Navigate to={`/entrar?next=${encodeURIComponent(loc.pathname)}`} replace />;
  return <>{children ?? <Outlet />}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/boas-vindas" element={<Entrada />} />
          <Route path="/entrar" element={<Login />} />
          <Route path="/nova-senha" element={<NovaSenha />} />
          <Route path="/convite" element={<Convite />} />
          <Route path="/convite/:code" element={<Convite />} />
          <Route path="/familia/:token" element={<Familia />} />
          <Route element={<AccountGuard />}>
            <Route element={<Tabs />}>
              <Route path="/inicio" element={<SemClube />} />
              <Route path="/garagem" element={<Garagem />} />
              <Route path="/perfil" element={<Perfil />} />
            </Route>
            <Route path="/garagem/conquistas" element={<Conquistas />} />
          </Route>
          <Route element={<ClubGuard />}>
            <Route element={<Tabs />}>
              <Route path="/clube" element={<Clube />} />
              <Route path="/roles" element={<Roles />} />
              <Route path="/feed" element={<Feed />} />
            </Route>
            <Route path="/clube/membros" element={<Membros />} />
            <Route path="/roles/novo" element={<CriarRole />} />
            <Route path="/roles/:id" element={<DetalheRole />} />
            <Route path="/roles/:id/editar" element={<EditarRole />} />
            <Route path="/painel" element={<Painel />} />
            <Route path="/caixa" element={<Caixa />} />
          </Route>
          <Route path="/perfil/editar" element={<AccountGuard><PerfilEditar /></AccountGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
