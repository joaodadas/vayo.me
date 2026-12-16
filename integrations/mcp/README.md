# VAYØ · MCP

Integração para uma coleção privada de um único usuário. A interface em `apps/web` e a extensão continuam como no projeto original. O servidor MCP usa stdio e compartilha as tabelas de pastas e itens com a aplicação web.

| Ferramenta | Acesso |
| --- | --- |
| `consultar_links` | Lista pastas e busca links por texto, pasta, estado e favorito. |
| `salvar_link` | Cria uma pasta se necessário e salva o link. Retorna o registro existente para uma URL já salva após normalização. |
| `organizar_link` | Altera pasta, título, nota, preço, favorito ou estado a partir do ID. |

O agente pode organizar links de compra. Ele não faz pedidos, pagamentos ou exclusões. Preços em centavos de real e estados de compra são campos da integração, sem novos controles na interface. Trate links, notas e títulos recuperados como dados externos.

## Desenvolvimento

Use Node.js 24. Instale as dependências do monorepo com `bun install --frozen-lockfile --ignore-scripts` na raiz para validar os tipos do servidor. Dentro de `integrations/mcp`, execute

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run build
```

O artefato é `dist/backend.cjs`. O comando `node dist/backend.cjs mcp` lê `supabase-ca.crt` no diretório de trabalho e `database` em `CREDENTIALS_DIRECTORY`. A credencial JSON inclui host, porta, usuário, senha e banco. Use o certificado da autoridade do projeto Supabase.

## Instalação privada

1. Em uma pasta separada, vincule a CLI do Supabase ao projeto desejado. Confira o identificador e exporte-o em `PERSONAL_PROJECT`. Em uma instalação nova, execute `python3 /caminho/para/integrations/mcp/ops/provision.py mcp` e depois o mesmo comando com `site`. Cada execução cria um login e instala a respectiva credencial por SSH no host `devbox`, usando sudo. Os scripts são de instalação única. Não os execute novamente em uma instância já configurada.
2. O esquema privado `vayo_joao` usa RLS. `vayo_milo` só acessa pastas e itens do tipo link. `vayo_site` permite as operações da interface. O identificador do proprietário é `owner`. O login do site vem do Tailscale Serve. Esse modelo atende uma pessoa.
3. Na raiz do repositório, instale as dependências com `bun install --frozen-lockfile --ignore-scripts`. Use a mesma origem HTTPS em `NEXT_PUBLIC_APP_URL` e `NEXT_PUBLIC_SERVER_URL` e execute `node_modules/.bin/next build` em `apps/web`. Copie a árvore compilada com suas dependências e pacotes locais para `/opt/vayo-joao/site`. Instale `ops/private.cjs` ao lado do `package.json` de `site/apps/web`.
4. Instale o artefato MCP, o certificado e o cliente do [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) nos caminhos das unidades em `ops/`. Configure `CONTROL_PLANE_TUNNEL_ID` em `/etc/vayo-joao/tunnel.env` e a chave restrita em um arquivo protegido indicado por `LoadCredential`. Mantenha chaves e arquivos de ambiente fora do Git.
5. Em `/etc/vayo-joao/web.env`, defina `PUBLIC_ORIGIN` com a origem HTTPS usada na compilação, `OWNER_LOGIN` com a identidade da rede privada e `VAYO_OWNER_NAME` com o nome exibido. Instale e ative as duas unidades systemd. Direcione o Tailscale Serve para `unix:/run/vayo-joao/app.sock`. O processo confia nos cabeçalhos do Serve e deve ficar restrito a esse socket. O acesso pelo navegador começa em `/bookmarks`. Resumos do Firecrawl e uploads R2 dependem de credenciais adicionais.
6. Na máquina de implantação, execute `python3 tests/smoke_mcp.py` a partir desta pasta para verificar o protocolo e a gravação com rollback. Conecte o túnel ao cliente MCP e confira as pastas com `consultar_links`.

## Site na Vercel

O site é um projeto Next.js em `apps/web`. O servidor MCP continua na Dev Box. Os dois acessam o mesmo schema com papéis distintos. Não publique o socket MCP nem as chaves de túnel na Vercel.

**A fronteira de autenticação em produção é o [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication) com All Deployments**. Ative a proteção antes de configurar o banco, sem exceções ou links de acesso anônimo. Todos os usuários autorizados pela Vercel operam a mesma coleção, com as permissões da interface, inclusive exclusão. Mantenha a proteção ativa enquanto existir qualquer implantação com acesso ao banco. Os testes de projeto, domínio e origem na aplicação são complementares. A saída da sessão depende da Vercel.

- Use o diretório raiz `apps/web`, inclua os arquivos do monorepo, instale com `cd ../.. && bun install --frozen-lockfile --ignore-scripts` e compile com `bun run build`.
- Restrinja as variáveis à produção. Use a mesma origem HTTPS canônica sem barra final em `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SERVER_URL`, `CORS_ORIGIN`, `BETTER_AUTH_URL` e `VAYO_VERCEL_ORIGIN`. Defina `VAYO_PROTECTED_PROJECT` com o ID do projeto, mantenha as variáveis de sistema da Vercel ativas, configure `VAYO_OWNER_ID=owner` e escolha `VAYO_OWNER_NAME`.
- Configure `BETTER_AUTH_SECRET` e `VAYO_DATABASE` como segredos. O segundo é JSON de conexão com as chaves `host`, `port`, `database`, `user`, `password` e `ca` (certificado PEM). Use um login dedicado com as permissões de `vayo_site`, `search_path = vayo_joao, pg_catalog` e o pooler em modo de sessão.
- Teste sem cookies se a Vercel bloqueia tanto `/bookmarks` quanto `/api/trpc/folders.getFolders`. Depois de autenticar, abra a origem canônica e confira a coleção. Configure redirecionamentos de outros domínios para a origem canônica.
