# Testar os alertas de pedidos expressos

1. No Vercel, configure as variáveis privadas `BLING_CLIENT_SECRET`, `BLING_ACCESS_TOKEN` (válido e com acesso a pedidos de venda), `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` de uma base Redis dedicada ao Notylla e `NOTYLLA_ALERT_KEY` (uma senha aleatória exclusiva com ao menos 24 caracteres). Não use valores públicos (`PUBLIC_`) nem salve segredos no Git.
2. Publique a versão com essas variáveis. No Bling, no aplicativo autorizado, escolha **Pedido de venda > Criado**, **versão 1**, e cadastre `https://notylla.vercel.app/api/webhooks/bling` como servidor. Se o domínio de produção mudar, ajuste a URL.
3. Abra `https://notylla.vercel.app/alertas`, digite a chave NOTYLLA_ALERT_KEY, clique em **Ativar alertas**, aceite a permissão e deixe a aba aberta. Teste com um **novo** pedido Mercado Envios Flex ou Entrega Direta.
4. O webhook autenticado guarda só o ID do pedido. A aba ativa pede ao servidor para consultar a fila de 30 em 30 segundos, sem consultar o Bling quando não há pendências. Se o serviço ainda não veio, a consulta é tentada novamente. Webhooks repetidos do mesmo pedido não geram outro alerta. A base conserva avisos por 24 h e marcas de deduplicação por 7 dias; pedidos sem modalidade são tentados por até 24 h. Use uma aba de alertas por navegador.
5. Nesta versão não há push com o navegador fechado, nem renovação automática do token Bling. Se expirar, atualize `BLING_ACCESS_TOKEN` no Vercel e faça novo deploy. A lista de pedidos com dados de clientes continua restrita ao ambiente local.

Referências: [Webhooks do Bling](https://developer.bling.com.br/webhooks), [API REST do Upstash Redis](https://upstash.com/docs/redis/features/restapi).
