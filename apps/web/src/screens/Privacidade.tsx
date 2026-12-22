import { Icon } from '../components/Icon';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="stack" style={{ gap: 6 }}>
    <h2 style={{ fontSize: 19, margin: 0 }}>{title}</h2>
    {children}
  </section>
);

/** Política de privacidade. Página pública: o Google pede o link na tela de login. */
export function Privacidade() {
  return (
    <div className="stack gap-20" style={{ maxWidth: 680, margin: '0 auto', minHeight: '100dvh', padding: 'calc(var(--top) + 24px) 20px calc(40px + var(--bottom))', lineHeight: 1.5 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 17, fontWeight: 700 }}>
        <span style={{ width: 26, height: 26, borderRadius: 8, background: 'var(--placa)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="roles" size={16} strokeWidth={2.4} />
        </span>
        Rolê
      </span>
      <h1 style={{ fontSize: 30, margin: 0 }}>Política de privacidade</h1>
      <p className="muted" style={{ margin: 0 }}>Última atualização: 22 de dezembro de 2026.</p>

      <p style={{ margin: 0 }}>
        O Rolê é um app para organizar motoclubes e rolês de moto. Esta página explica quais dados o app guarda, quem vê cada um e como apagar tudo.
      </p>

      <Section title="O que guardamos">
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          <li>Conta: e-mail e, se você entrar com o Google, seu nome e sua foto do Google.</li>
          <li>Perfil: nome, foto, telefone, suas motos e a validade da CNH, se você preencher.</li>
          <li>Clube e rolês: clubes de que participa, rolês que criou ou confirmou, check-ins, posts, fotos e mensalidades registradas pela diretoria.</li>
          <li>Ficha de emergência: tipo sanguíneo, alergias, remédios, plano de saúde e contato de emergência, só se você preencher.</li>
          <li>Avisos: o endereço técnico do seu aparelho para receber notificações, se você permitir.</li>
        </ul>
      </Section>

      <Section title="Quem vê">
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          <li>Membros do seu clube veem seu perfil, suas motos, os rolês e o mural do clube.</li>
          <li>A ficha de emergência só é vista por você, pela diretoria do seu clube e por quem organiza um rolê que você confirmou.</li>
          <li>O QR da carteirinha mostra só seu primeiro nome, sua foto e se você é membro ativo.</li>
          <li>O link de família mostra o rolê e os check-ins de quem compartilhou, enquanto o link existir.</li>
        </ul>
      </Section>

      <Section title="Localização">
        <p style={{ margin: 0 }}>
          Se você ligar &quot;avisar quando eu chegar&quot;, o app usa o GPS do aparelho para perceber que você chegou numa parada. A posição fica no seu aparelho: o que vai para o servidor é só o check-in na parada.
        </p>
      </Section>

      <Section title="O que não fazemos">
        <p style={{ margin: 0 }}>
          Não vendemos seus dados, não mostramos anúncios e não compartilhamos nada com terceiros além dos serviços que fazem o app funcionar, como o Supabase (banco de dados e login), a Cloudflare (hospedagem) e o Google (se você entrar com ele).
        </p>
      </Section>

      <Section title="Apagar seus dados">
        <p style={{ margin: 0 }}>
          Em Perfil, &quot;Apagar conta&quot; apaga sua conta, seu perfil, suas motos, sua ficha de emergência e sua carteirinha. Se tiver dúvidas, fale com a gente pelo e-mail de suporte que aparece na tela de login do Google.
        </p>
      </Section>
    </div>
  );
}
