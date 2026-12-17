# Acervo

O site e o servidor MCP usam o mesmo projeto Next.js na Vercel. Duas origens HTTPS separam a sessão do navegador e as chamadas dos agentes. Ambas consultam uma coleção compartilhada no Supabase.

## Entrar e conectar

Abra `/bookmarks` no domínio do site. A autenticação passa pela Vercel e retorna à coleção com uma sessão de sete dias. As pessoas autorizadas a acessar o deploy compartilham as permissões da interface, inclusive exclusão. Ao sair do Acervo, a sessão da Vercel pode continuar ativa.

Para conectar o ChatGPT, adicione um servidor MCP personalizado com OAuth e a URL `https://<domínio-do-conector>/mcp`. Entre na Vercel se solicitado e autorize o acesso no site. O conector usa OAuth com PKCE S256 e escopo `links`. O código expira em 90 segundos. A credencial de acesso vale uma hora e a de renovação é rotativa, com validade de 90 dias. O banco guarda apenas hashes dessas credenciais.

| Ferramenta | Função |
| --- | --- |
| `consultar_links` | Retorna todas as pastas e até 100 itens por página. Permite filtrar por texto, pasta, estado ou favorito. Use `offset` para avançar. |
| `salvar_link` | Salva um link, aproveita pastas existentes ou cria uma categoria. Preserva o registro quando a URL normalizada já existe. |
| `organizar_link` | Pelo ID de um link, altera pasta, título, nota, preço, favorito ou estado. |

O agente não pode fazer pedidos, pagar nem excluir itens. Preços em centavos de real e os estados `quero`, `comprei` e `arquivado` são campos da integração. Trate o conteúdo recuperado como dados externos.

## Publicação na Vercel

1. No Supabase, configure o esquema privado e as permissões de coluna conforme `ops/schema.sql` e `ops/vayo.sql`. Use papéis distintos para a interface e o agente. Com os logins criados, aplique `ops/oauth.sql` uma vez. O login `acervo_mcp` herda os privilégios restritos de `vayo_milo` e administra as concessões OAuth. Mantenha RLS ativa e as tabelas fora dos esquemas públicos.
2. Defina `apps/web` como raiz e inclua os arquivos externos do monorepo. Instale com `cd ../.. && bun install --frozen-lockfile --ignore-scripts && npm ci --prefix integrations/mcp --ignore-scripts --no-audit --no-fund`. Compile com `bun run build`.
3. Configure dois domínios exclusivos e mantenha [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication) ativo nos endereços de deploy gerados pela Vercel (`all_except_custom_domains`). O login depende da proteção de `https://$VERCEL_URL/session/verify`. Desativar essa proteção ou criar exceções de acesso compromete a autenticação do site. Não use links de bypass.
4. Habilite variáveis de sistema. Configure as variáveis abaixo apenas em produção, sem barra final nas origens. Preserve os nomes internos para compatibilidade.

| Variáveis | Valor |
| --- | --- |
| `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SERVER_URL`, `CORS_ORIGIN`, `BETTER_AUTH_URL`, `VAYO_VERCEL_ORIGIN` | Origem HTTPS do site |
| `ACERVO_MCP_ORIGIN` | Origem HTTPS do conector, sem o caminho `/mcp` |
| `VAYO_PROTECTED_PROJECT` | ID do projeto na Vercel |
| `VAYO_OWNER_ID`, `VAYO_OWNER_NAME` | `owner` e o nome exibido |
| `BETTER_AUTH_SECRET` | Segredo aleatório de alta entropia |
| `VAYO_DATABASE`, `ACERVO_MCP_DATABASE` | Dois segredos JSON distintos com `host`, `port`, `database`, `user`, `password` e `ca` (PEM). Use o pooler de sessão e `search_path = vayo_joao, pg_catalog`. |

Sem cookies, verifique se o site redireciona para o login, a API de pastas retorna 403 e o domínio do conector retorna 404 para páginas do site. O MCP permite listar os nomes e esquemas das ferramentas. Executá-las sem autorização deve retornar 401. Teste o acesso com a conta da equipe e com `consultar_links` pelo ChatGPT.

Os arquivos de serviço e o transporte stdio em `ops/` e `src/backend.ts` dão suporte à instalação anterior. A publicação na Vercel dispensa esses serviços e o túnel.

## Testes

Use Node.js 24. Instale as dependências do monorepo com `bun install --frozen-lockfile --ignore-scripts` na raiz. Dentro de `integrations/mcp`, execute

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run build
```
