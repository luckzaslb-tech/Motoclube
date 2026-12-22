# Rolê (nome provisório)

App de motoclube, v1 como PWA. Segue as 11 telas aprovadas no canvas de design.

**O que tem na v1:** página do clube com convite por link e QR, perfil do membro com km e ranking, feed do clube, criar rolê com paradas (foto, km, horário), confirmar presença, página da família sem conta e painel do clube.

**Fica para o app nativo (Expo):** localização a cada 20 min e check-in automático. Na v1 o check-in é manual: o piloto toca em "Cheguei" em cada parada.

## Estrutura

```
apps/web        PWA (Vite + React 19 + TypeScript)
packages/core   tipos, regras (km, ranking, horários), validação, API
                ├─ demo/      API local (dados no aparelho) para testar sem servidor
                └─ supabase/  API de verdade
supabase/       migração do banco (tabelas, permissões, funções) e teste
```

## Rodar

Precisa de Node 22+ e pnpm 10.

```bash
pnpm install
pnpm dev          # abre em http://localhost:5173
pnpm test         # testes de regras (km, ranking, permissões no demo)
pnpm typecheck
pnpm build        # gera apps/web/dist, com service worker
```

Sem configurar nada, o app roda em **modo demo**: o clube "Lobos da Serra MC" com membros, rolês e fotos fica salvo só no navegador. Na tela "Entrar" dá para entrar como Rafael (diretor), Marcos (presidente) ou Juliana (membro). Em Perfil, "Recomeçar o demo" volta tudo ao início.

## Ligar no Supabase

1. Crie um projeto em supabase.com com a conta que vai ser dona do app.
2. No **SQL Editor**, rode os arquivos de `supabase/migrations/` inteiros, um de cada vez, na ordem do nome:
   - `20261215000000_init.sql`: tabelas, regras de acesso (RLS), funções e o bucket de fotos `photos`;
   - `20261216000000_editar_cancelar.sql`: coordenadas das paradas, editar e cancelar rolê;
   - `20261216050000_garage.sql`: garagem (apelido, cor, plano de manutenção, diário e documentos da moto);
   - `20261216100000_commutes.sql`: trajeto fixo;
   - `20261216200000_push_and_badge.sql`: push do lembrete e cor do escudo do clube;
   - `20261217000000_membros_e_correcoes.sql`: cargos, tirar e sair do clube, apagar conta, editar e apagar post e comentário, desfazer check-in;
   - `20261218000000_mensalidade_caixa.sql`: mensalidade e caixa do clube;
   - `20261219000000_family_view_coords.sql`: coordenadas das paradas na página da família (mapa de verdade);
   - `20261220000000_avisos_e_checkin_offline.sql`: avisos do clube por push (fila, preferências, gatilhos) e check-in feito sem sinal.
   - `20261221000000_ficha_relatorios_amigos.sql`: ficha de emergência, carteirinha com QR, mês em que a mensalidade começou (para o relatório de inadimplência) e rolê entre amigos (sem clube, com link de convite);
   - `20261222000000_trajetos_com_mapa.sql`: trajetos do dia a dia com lugares no mapa, ida e volta, hora de saída e sem dia fixo. Rode antes de publicar o app novo;
   - `20261223000000_rachar_conta.sql`: rachar a conta do rolê (cada um paga direto por Pix, quem pagou confirma) e o ajuste para desligar esses avisos.

   Com o Supabase CLI, `supabase link` e `supabase db push` fazem o mesmo.
3. Em **Authentication → Providers**:
   - **Email**: deixe ligado, com "Confirm email" ligado. A conta é com e-mail e senha: o e-mail de confirmação chega só quando a conta é criada (e quando a pessoa pede "Esqueci a senha").
   - **Google**: ligue e cole o Client ID e o Secret de um OAuth Client do Google Cloud (tipo "Web application"). No Google, a URL de redirecionamento autorizada é `https://SEU-PROJETO.supabase.co/auth/v1/callback`.
4. Em **Authentication → URL Configuration**: em Site URL, coloque o endereço onde o app vai ficar. Em Redirect URLs, coloque esse endereço com `/**` no fim, e `http://localhost:5173/**` para testar.
5. Copie `apps/web/.env.example` para `apps/web/.env.local` e preencha com os dados de **Project Settings → API**:
   ```
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=...
   ```
6. `pnpm dev`. Com as duas variáveis preenchidas, o app usa o Supabase e o modo demo some.

### Lembrete do trajeto com o app fechado (push)

Sem isto o lembrete do trajeto fixo só aparece com o app aberto ou em segundo plano (e a pergunta sempre espera na Garagem).

1. Gere as chaves VAPID: `npx web-push generate-vapid-keys`.
2. Coloque a chave pública em `apps/web/.env.local` (e na hospedagem):
   ```
   VITE_VAPID_PUBLIC_KEY=...
   ```
3. Guarde os segredos da função e publique-a:
   ```
   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:voce@seudominio
   supabase functions deploy commute-reminders
   ```
4. Ligue as extensões **pg_cron** e **pg_net** (Database → Extensions), guarde no **Vault** os segredos `project_url` (https://SEU-PROJETO.supabase.co) e `service_role_key`, e rode o `cron.schedule` que está comentado no fim de `20261216200000_push_and_badge.sql`. A função roda a cada 10 minutos e só avisa uma vez por dia por trajeto.
### Avisos do clube por push

Precisa do passo anterior pronto (chaves VAPID, Vault, pg_cron e pg_net). Avisa rolê novo, remarcado e cancelado, 2 h antes da saída (para quem vai ou talvez), pedido para entrar e "Já paguei" (para a diretoria) e pedido aprovado (para a pessoa). Cada um escolhe o que recebe em Perfil → Ajustes.

1. Rode a migração `20261220000000_avisos_e_checkin_offline.sql`.
2. Publique a função: `supabase functions deploy club-push` (com "Verify JWT" ligado; usa os mesmos segredos VAPID).
3. Rode o `cron.schedule` comentado no fim da migração. A função roda a cada minuto.

Os gatilhos do banco põem os avisos numa fila (`push_outbox`), um por pessoa, e a função manda. Sem a função publicada a fila só acumula; avisos com mais de 12 h não saem mais.

O primeiro usuário cria o clube em "Criar o clube" e vira presidente. Os outros entram pelo link ou QR do convite.

### Publicar

No Cloudflare: `pnpm build` (lê as variáveis `VITE_*` do `apps/web/.env.local`) e, dentro de `apps/web`, `npx wrangler deploy`. A configuração está em `apps/web/wrangler.jsonc` (Worker `role-motoclube`, com as rotas caindo no `index.html`). No Supabase, em Authentication → URL Configuration, o endereço publicado precisa estar em Site URL e em Redirect URLs.

Qualquer hospedagem de site estático serve (Vercel, Netlify, Cloudflare Pages). Use `pnpm build` como comando de build e `apps/web/dist` como pasta publicada. Configure as duas variáveis `VITE_SUPABASE_*` na hospedagem. Todas as rotas precisam cair no `index.html`, porque links como `/convite/LOBOS7` e `/familia/...` são abertos direto.

### Testar o banco localmente (opcional)

`supabase/tests/stub_supabase.sql` imita o que o Supabase traz pronto (papéis, `auth.users`, `auth.uid()`, storage). Isso permite rodar a migração num Postgres 15+ comum e depois `supabase/tests/smoke.sql`. O smoke test cobre:
- membro pendente não vê nada;
- quem é de fora não vê o clube;
- membro não corrige presença nem se promove;
- a página da família funciona sem conta e expira quando o rolê termina;
- o km só conta depois do fim do rolê.

`supabase/tests/avisos.sql` (depois de todas as migrações) mostra quem recebe cada aviso e testa o check-in enviado depois, sem sinal. `supabase/tests/contas.sql` testa o rachar a conta: quem vê, quem confirma e quem recebe aviso.

```bash
createdb role_test
psql role_test -f supabase/tests/stub_supabase.sql
psql role_test -f supabase/migrations/20261215000000_init.sql
psql role_test -f supabase/tests/smoke.sql
```

## Regras que o código segue

- **Km do membro:** soma a distância dos rolês do clube em que a pessoa marcou "Vou", contada depois que o rolê termina. Quem organizou o rolê (ou um diretor) pode corrigir quem foi de fato em "Quem foi", na página do rolê.
- **Ranking:** km no mês ou no ano. Empate em km fica na mesma posição.
- **Montar o rolê:** cada parada é buscada pelo nome (Photon/OpenStreetMap). Com todas no mapa, km e horários saem da estrada (OSRM), no ritmo de grupo (tempo de carro + 15%), e cada parada ganha sugestões de foto (Wikimedia Commons). Horário escrito à mão fica; os seguintes contam a partir dele.
- **Editar e cancelar:** quem organizou ou um diretor, até o rolê terminar. Mudar a data ou a hora da saída publica um aviso no feed. Cancelado sai dos próximos, não dá km e também avisa no feed.
- **Bate e volta:** com "Volta para a saída" ligado, o destino vira parada (com tempo lá, 1 h por padrão) e o rolê termina no ponto de saída; o km e a chegada contam a volta. Não existe parada só na volta: as paradas ficam na ida.
- **Membros:** só o presidente muda cargos (diretor ou membro) e passa a presidência; ele vira diretor. O presidente tira qualquer um; diretor tira membros e recusa pedidos. Quem sai ou é tirado deixa os próximos rolês, mas o que publicou fica. O presidente só sai do clube depois de passar a presidência; se for o único membro, o clube é apagado.
- **Apagar conta:** apaga perfil, motos, posts, comentários, check-ins e presenças. Rolês que a pessoa organizou passam para o presidente do clube. Presidente de clube com outros membros passa a presidência antes. As fotos enviadas ficam no bucket.
- **Corrigir:** quem publicou edita a legenda (aparece "editado"); quem publicou ou um diretor apaga post e comentário. O check-in pode ser desfeito enquanto o rolê não termina, e o post dele sai do feed.
- **Mensalidade e caixa:** o app só registra; o dinheiro vai para o Pix do clube. A diretoria define valor, vencimento (dia 1 a 28) e chave Pix. O membro toca em "Já paguei" e a diretoria confirma (ou marca direto). Só a diretoria vê quem pagou; todo membro vê o saldo e os lançamentos. Saldo = mensalidades confirmadas + entradas − saídas. Valores em centavos.
- **Navegar:** a página do rolê abre a rota no Google Maps (saída, até 9 paradas e chegada) e o Waze até a próxima parada (o ponto de encontro antes da saída; depois, a parada seguinte ao seu último check-in).
- **Avisos:** quem causou o aviso não recebe. Rolê novo, remarcado e cancelado vão para os membros que não marcaram "Não vou"; o lembrete 2 h antes vai para quem marcou Vou ou Talvez (rolê criado menos de 3 h antes não tem lembrete). Pedido aprovado sempre avisa.
- **Sem sinal:** o "Cheguei" sem internet fica guardado no aparelho com a hora do toque e vai sozinho quando o sinal volta. O servidor aceita essa hora se ela cair dentro do rolê e tiver até 24 h. O último roteiro, a lista de rolês e os membros abrem sem internet com o que foi visto por último. Ao sair da conta, as cópias são apagadas.
- **Chegada pelo GPS:** com "Avisar quando eu chegar" ligado e o app aberto, a 250 m de uma parada o app vibra e sugere o "Cheguei". Não faz check-in sozinho.
- **Página da família:** mostra o roteiro, os horários previstos e as paradas em que o piloto tocou em "Cheguei". Não precisa de conta. Para de funcionar quando o rolê termina ou é encerrado.
- **Entrar no clube:** pelo link ou QR do convite. Se o clube aprova quem entra, a pessoa espera um diretor.
