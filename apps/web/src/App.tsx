import { type ReactNode, useEffect, useLayoutEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { Tour } from './components/Tour';
import { Loading, TabBar } from './components/ui';
import { useSession } from './lib/session';
import { Clube } from './screens/Clube';
import { Conquistas } from './screens/Conquistas';
import { Convite } from './screens/Convite';
import { CriarRole, CriarRoleAmigos, EditarRole } from './screens/CriarRole';
import { Amigos } from './screens/Amigos';
import { Carteirinha, Verificar } from './screens/Carteirinha';
import { ConviteRole } from './screens/ConviteRole';
import { Ficha } from './screens/Ficha';
import { Fichas } from './screens/Fichas';
import { Relatorios } from './screens/Relatorios';
import { DetalheRole } from './screens/DetalheRole';
import { Entrada } from './screens/Entrada';
import { Familia } from './screens/Familia';
import { Feed } from './screens/Feed';
import { Garagem } from './screens/Garagem';
import { Login } from './screens/Login';
import { Privacidade } from './screens/Privacidade';
import { Membros } from './screens/Membros';
import { NovaSenha } from './screens/NovaSenha';
import { Painel } from './screens/Painel';
import { Caixa } from './screens/Caixa';
import { Perfil } from './screens/Perfil';
import { PerfilEditar } from './screens/PerfilEditar';
import { Conta } from './screens/Conta';
import { RacharConta } from './screens/RacharConta';
import { TrajetoEditar } from './screens/TrajetoEditar';
import { Trajetos } from './screens/Trajetos';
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
  return (
    <>
      <Outlet />
      <TabBar />
    </>
  );
}

/**
 * O tour passa por abas que ficam em guardas diferentes (clube x conta): fica
 * fora das rotas para não desmontar (e recomeçar do zero) ao trocar de aba.
 */
const TAB_PATHS = ['/clube', '/roles', '/trajetos', '/garagem', '/perfil'];

function ClubTour() {
  const { session, club } = useSession();
  const { pathname } = useLocation();
  const onTab = TAB_PATHS.includes(pathname);
  // Só começa numa aba: um link direto (rolê, painel) não é desviado para o tour.
  const [armed, setArmed] = useState(onTab);
  useEffect(() => {
    if (onTab) setArmed(true);
  }, [onTab]);
  return session && club && armed ? <Tour /> : null;
}

/** Telas pessoais (garagem, perfil): basta ter conta, com ou sem clube. */
function AccountGuard({ children }: { children?: ReactNode }) {
  const s = useSession();
  const loc = useLocation();
  if (!s.ready) return <Loading />;
  if (!s.session) return <Navigate to={`/entrar?next=${encodeURIComponent(loc.pathname)}`} replace />;
  return <>{children ?? <Outlet />}</>;
}

/** Tela nova abre no topo. Ao voltar, o navegador devolve a posição de antes. */
function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (type !== 'POP') window.scrollTo(0, 0);
  }, [pathname, type]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <div className="app">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/boas-vindas" element={<Entrada />} />
          <Route path="/entrar" element={<Login />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/nova-senha" element={<NovaSenha />} />
          <Route path="/convite" element={<Convite />} />
          <Route path="/convite/:code" element={<Convite />} />
          <Route path="/familia/:token" element={<Familia />} />
          <Route path="/verificar/:token" element={<Verificar />} />
          <Route path="/amigos/convite/:token" element={<ConviteRole />} />
          <Route element={<AccountGuard />}>
            <Route element={<Tabs />}>
              <Route path="/inicio" element={<SemClube />} />
              <Route path="/trajetos" element={<Trajetos />} />
              <Route path="/garagem" element={<Garagem />} />
              <Route path="/perfil" element={<Perfil />} />
            </Route>
            <Route path="/trajetos/novo" element={<TrajetoEditar />} />
            <Route path="/trajetos/:id" element={<TrajetoEditar />} />
            <Route path="/garagem/conquistas" element={<Conquistas />} />
            <Route path="/perfil/ficha" element={<Ficha />} />
            {/* Rolês entre amigos não têm clube; o rolê de clube confere a vaga dentro da tela. */}
            <Route path="/amigos" element={<Amigos />} />
            <Route path="/amigos/novo" element={<CriarRoleAmigos />} />
            <Route path="/roles/:id" element={<DetalheRole />} />
            <Route path="/roles/:id/contas/nova" element={<RacharConta />} />
            <Route path="/roles/:id/contas/:billId" element={<Conta />} />
            <Route path="/roles/:id/editar" element={<EditarRole />} />
          </Route>
          <Route element={<ClubGuard />}>
            <Route element={<Tabs />}>
              <Route path="/clube" element={<Clube />} />
              <Route path="/roles" element={<Roles />} />
              <Route path="/feed" element={<Feed />} />
            </Route>
            <Route path="/clube/membros" element={<Membros />} />
            <Route path="/roles/novo" element={<CriarRole />} />
            <Route path="/painel" element={<Painel />} />
            <Route path="/painel/fichas" element={<Fichas />} />
            <Route path="/relatorios" element={<Relatorios />} />
            <Route path="/carteirinha" element={<Carteirinha />} />
            <Route path="/caixa" element={<Caixa />} />
          </Route>
          <Route path="/perfil/editar" element={<AccountGuard><PerfilEditar /></AccountGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ClubTour />
      </div>
    </BrowserRouter>
  );
}
