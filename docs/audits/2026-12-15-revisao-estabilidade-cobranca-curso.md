# Revisão de estabilidade, cobrança e curso

## Estabilidade

A trava de recarga do cliente HTTP podia ser apagada por uma resposta bem-sucedida de outra rota. Após a montagem seguinte, uma recusa persistente de organização podia provocar nova recarga. A marca agora identifica a página e a rota que recusou acesso. Somente a recuperação dessa rota limpa a marca na mesma página.

O teste de regressão reproduziu duas recargas onde deveria ocorrer uma. A correção passou nos testes do cliente HTTP. O episódio observado em `/owner` não teve sua causa comprovada e não há evidência de que essa rota use essa trava.

## Cobrança Cloud

O modelo aprovado está descrito em [ADR-0005](../adr/0005-cloud-direto-e-assinatura-por-tenant.md). O proprietário cria a empresa e administra plano, período, estado e preço em `/owner`. As cotas consultam o catálogo e a assinatura. O registro de pagamento continua manual. Empresas antigas sem assinatura permanecem compatíveis.

A cobrança em `/admin/billing` pertence à operação Vendor de licenças. A licença de instalação `ACT_...` continua separada da assinatura de cada empresa Cloud. O provedor de cobrança Vendor habilitado no código é o manual.

Para uma fase futura, o proprietário precisa definir preços, ciclos e política de atraso antes de escolher um gateway. Checkout, confirmação por webhook, conciliação, comunicação de atraso e portal da empresa exigem implementação e testes próprios. Nenhuma cobrança foi executada nesta revisão.

## Curso

O catálogo contém 85 módulos, 332 lições e 1.446 capturas cadastradas. A verificação encontrou todos os arquivos de captura e todas as referências de passos, sem IDs de lição duplicados.

Os módulos de cobrança descrevem telas e operações de referência que divergem da instalação atual. O curso sinaliza essa diferença, indica os painéis atuais e desativa a simulação dessas lições até a produção de capturas fiéis. A aula de atualização corresponde ao painel administrativo do servidor em `/app/settings/atualizacao`; sua execução depende da instalação e do agente no host.

A revisão automática de arquivos não confirma a fidelidade visual e textual de todas as demais lições. Recomenda-se comparar as capturas restantes com cada tela antes de considerá-las validadas.

## Canais

A integração Zernio permanece no código. As rotas nativas de Instagram e TikTok foram retiradas. A seção Redes sociais aparece dentro do Provedor parceiro.
