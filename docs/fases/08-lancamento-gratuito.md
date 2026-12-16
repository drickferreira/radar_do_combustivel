# Fase 8 — Lançamento gratuito (proposta)

> Preparada em 2026-12-16. Adriano aprovou o rumo no mesmo dia:
> **Android primeiro, beta custo zero** (APK sem loja), Play Store só
> depois de validar. Nada foi publicado no GitHub ainda; os arquivos
> abaixo estão preparados localmente para aprovação dele.
> Premissa: app totalmente gratuito para o usuário e somente serviços
> gratuitos, pelo menos no princípio.

## Estado verificado no repositório

- Monorepo TypeScript: `apps/mobile` (React Native/Expo + MapLibre),
  `apps/api` (Node/Fastify), `apps/etl` (dados ANP) e `packages/shared`.
- MVP funcional até a Fase 7: mapa/lista, detalhe, busca, comparação de
  2–3 postos, rota nativa, favoritos locais, fiscalizações, preços,
  score de qualidade, testes e CI.
- Mapa já usa OpenFreeMap (gratuito); favoritos são locais
  (AsyncStorage), sem conta de usuário.
- Ainda não há `eas.json`, política de privacidade, deploy de produção
  nem agendamento do ETL. A Fase 7 deixou TestFlight/Play internal
  explicitamente para a Fase 8+.

## Arquitetura custo zero proposta

| Camada | Serviço gratuito | Observação |
| --- | --- | --- |
| Banco | Supabase Free (PostgreSQL + PostGIS) | 500 MB de banco, 5 GB de egress/mês; pausa após ~1 semana de baixa atividade |
| API | GCP Cloud Run (southamerica-east1 — São Paulo, mesma região do Supabase, min-instances=0, max-instances=1–2) | Free tier mensal generoso para o MVP, mas exige conta de billing e **não tem teto rígido de gasto** — configurar alerta de orçamento |
| ETL | GitHub Actions agendado (repo público) | Sem Cloud Run Jobs; segredos do banco nos secrets do repositório |
| Builds | Expo EAS Free | 15 builds Android + 15 iOS/mês, fila de baixa prioridade |
| Mapa | OpenFreeMap + MapLibre | Já implementado; manter atribuição OSM |
| Política de privacidade / página do app | GitHub Pages | Gratuito; obrigatório para as lojas |
| Monitoramento | Logs do Cloud Run + checagem de uptime gratuita + alerta de orçamento GCP | Sem analytics de terceiros no início (simplifica LGPD e formulários das lojas) |

## O que quebra o "zero absoluto": as lojas

- **Google Play:** US$ 25 uma única vez para a conta de desenvolvedor.
  Conta pessoal nova ainda exige teste fechado com 12 testadores por
  14 dias antes da produção.
- **App Store (iOS):** US$ 99 **por ano**. Recomendação: adiar o iOS
  até validar no Android.
- **Custo zero de verdade no início:** beta Android com APK distribuído
  via EAS internal distribution / GitHub Releases, sem loja. Depois,
  com validação, os US$ 25 do Play são o primeiro gasto (único).

## Riscos e mitigações

1. **Supabase Free pausa por inatividade e limita o banco a 500 MB.**
   Mitigações: ETL semanal mantém atividade; medir o tamanho real do
   banco com dados do Brasil inteiro antes do lançamento; podar
   histórico (fiscalizações desde 2019 e amostras antigas são os
   candidatos), manter só o necessário para score/preço atual.
   Gatilho de saída: banco acima de ~350 MB.
2. **Cloud Run pode gerar cobrança se passar do free tier.**
   Mitigações: max-instances baixo, rate limit já existente, cache
   HTTP mais longo (preço da ANP muda semanalmente; nearby pode ir de
   30s para 5–15 min), alerta de orçamento em valor simbólico.
3. **Sem backup automático no Supabase Free.**
   Mitigação: `pg_dump` periódico via GitHub Actions (artefato ou
   release privada) — os dados são públicos da ANP e o ETL reconstrói
   tudo, então o risco real é baixo.
4. **Dados da ANP têm atraso/amostragem.**
   Mitigação: disclaimer já existe no README; exibir data da coleta do
   preço na tela do posto e deixar claro que não é preço em tempo real.
5. **Localização do usuário.**
   Mitigação: sem conta, sem rastreamento, favoritos só no aparelho;
   política de privacidade curta dizendo exatamente isso.

## Sequência sugerida

1. **Validar dados e tamanho:** rodar ETL completo (cadastro, preços,
   qualidade) num Supabase Free, medir tamanho do banco e tempo das
   queries de nearby/compare; podar histórico se necessário.
2. **Subir a API:** Cloud Run com `DATABASE_URL` do Supabase, CORS
   restrito, cache ajustado, alerta de orçamento; smoke test público.
3. **Automatizar o ETL:** workflows agendados no GitHub Actions
   (preços semanal; cadastro/qualidade mensal) + `workflow_dispatch`
   para rodar manualmente; backup periódico.
4. **Preparar o app:** `eas.json` (preview = APK interno, production =
   AAB), `EXPO_PUBLIC_API_URL` de produção, versão/ícones/splash,
   política de privacidade no GitHub Pages.
5. **Beta fechado Android (custo zero):** APK para um grupo pequeno,
   coletar feedback de uso real (preço bate? posto existe? mapa ok?).
6. **Decisão de loja:** se o beta validar, conta Play (US$ 25 único),
   teste fechado de 12 testadores/14 dias e publicação. iOS só depois,
   se houver demanda que justifique US$ 99/ano.

## Preparado localmente (aguardando aprovação para commitar)

- `apps/mobile/eas.json` — perfis `development`/`preview` gerando APK
  de distribuição interna (beta) e `production` gerando AAB para o
  Play no futuro. Falta rodar o vínculo com a conta Expo
  (`eas init` grava o `projectId` no `app.json`) e definir
  `EXPO_PUBLIC_API_URL` de produção nas variáveis do EAS.
- `.github/workflows/etl.yml` — ETL agendado: preços semanal (terça,
  09h BRT), cadastro mensal (dia 2), qualidade mensal (dia 3), mais
  execução manual com escolha de job/UF. Sem o secret `DATABASE_URL`,
  avisa e encerra sem erro.
- `docs/privacidade.md` — rascunho da política de privacidade do beta
  (sem cadastro, sem rastreamento, favoritos só no aparelho).

- `infra/scripts/deploy-api.sh` atualizado localmente em 2026-12-16
  (aguardando aprovação junto com os demais arquivos da Fase 8): tag
  de imagem pelo commit, `DATABASE_URL` via Secret Manager
  (`radar-database-url`), `max-instances=1`, `DB_POOL_MAX=5`, CORS
  desligado (cliente nativo), health check ao final e modo `DRY_RUN=1`
  para conferir os comandos sem executar. Falta só o alerta de
  orçamento no Google Cloud, que é configuração da conta.

## Pendências técnicas conhecidas

- Conexão com o Supabase: API usa o transaction pooler (Supavisor,
  porta 6543); ETL/migrations no GitHub Actions usam o **session
  pooler** (porta 5432 no host do pooler) — a conexão direta
  (`db.<ref>.supabase.co`) é IPv6-only no Free e os runners do
  GitHub Actions só têm IPv4, então ela falharia lá. As duas strings
  levam `?uselibpqcompat=true&sslmode=require` e usuário `postgres.<project-ref>`.
  Não usar `?sslmode=require` sozinho: o driver `pg` o trata como
  verificação completa e a conexão com o pooler falha com
  `SELF_SIGNED_CERT_IN_CHAIN` (confirmado na execução ETL ANP #3,
  em 2026-12-16; a #4, com o sufixo corrigido, passou).

## Decisões pendentes de Adriano

- Contas (2026-12-16): Adriano já tem Supabase e conta Google
  (confirmar billing do Google Cloud ativado); Expo ainda não,
  criar gratuitamente com login do GitHub quando for gerar o APK.
- Quanto tempo por semana dedicar, sem competir com a busca de emprego?
