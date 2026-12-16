---
type: prd
project: Clientix
status: proposta-para-validacao
last_updated: 2026-12-16
---

# Proposta de planos e política comercial do Cloud

Esta proposta organiza as decisões necessárias antes de conectar um gateway. Ela não altera a cobrança atual e não fixa preços. Valores e condições comerciais aguardam validação do proprietário do produto.

## Escopo

No Cloud operado pela Clientix, cada empresa contratante tem uma assinatura por tenant. Em self-host, a licença `ACT_...` autoriza a instalação inteira. Quem opera essa instalação decide se cobra os próprios tenants e pode manter empresas sem assinatura. Os dois modelos permanecem separados, conforme [ADR-0005](../adr/0005-cloud-direto-e-assinatura-por-tenant.md) e [ADR-0004](../adr/0004-cobranca-do-revendedor.md).

O catálogo deve ser próprio de cada instalação. No Cloud Clientix, a equipe que opera o Cloud administra seus planos. Em uma instalação self-host, o administrador daquela instalação administra o catálogo local, caso ative a cobrança por tenant. Uma alteração de catálogo em uma instalação não altera o catálogo de outra.

## O que já existe

O banco já tem três identificadores estáveis no catálogo inicial. Os limites abaixo são os valores semeados no código. Eles são um ponto de partida técnico, não uma tabela comercial aprovada.

| Plano atual | Pessoas | Canais | Recursos iniciais |
| --- | ---: | ---: | --- |
| Essencial (`standard`) | 3 | 1 | IA ativa, campanhas e chamadas de voz inativas |
| Profissional (`pro`) | 10 | 5 | IA, campanhas e chamadas de voz ativas |
| Escala (`enterprise`) | Sem teto definido | Sem teto definido | IA, campanhas e chamadas de voz ativas |

O catálogo é semeado no banco. A tela `/owner` permite atribuir um desses planos, registrar preço negociado por empresa, moeda, ciclo, período e estado da assinatura. O preço é manual. Ainda não existe uma tela para criar ou editar o catálogo. Os identificadores são restritos no schema e nas rotas.

A assinatura já admite ciclos mensal, anual ou personalizado. Os preços ficam registrados na assinatura da empresa. O catálogo não define preço público. Não há checkout, cobrança automática, faturas ou portal de autoatendimento.

## Regras vigentes

A [ADR-0005](../adr/0005-cloud-direto-e-assinatura-por-tenant.md) define a primeira fase manual:

- A assinatura vale para uma organização dentro da instalação.
- Uma assinatura ativa vale até o fim do período registrado.
- O teste termina na primeira data entre o fim do teste e o fim do período.
- Atraso não ganha dias adicionais além do período pago.
- Cancelamento agendado mantém o acesso até o fim do período.
- Depois do vencimento, o acesso ao CRM e aos dados existentes continua. Operações controladas por cota deixam de aceitar novos usos. Os dados não são removidos.
- Empresa sem assinatura registrada permanece compatível e sem cobrança.
- O proprietário da plataforma registra as alterações e os preços manualmente.

## Política proposta para a próxima fase

### Catálogo por instalação

Manter Essencial, Profissional e Escala como os três planos iniciais. Dar ao Platform Owner controle local para criar planos, editar planos e arquivá-los. Um plano já usado por uma assinatura não deve ser apagado. Seu identificador deve permanecer estável.

Alterações de limites ou recursos devem criar uma nova versão comercial. Novas assinaturas usam a versão atual. Assinaturas existentes conservam os limites e o preço acordados até a renovação ou até uma migração explícita aprovada pelo proprietário. O sistema atual não congela a versão do catálogo por assinatura, então isso exige trabalho de schema e aplicação antes de permitir editar livremente um plano ativo.

### Preços e ciclos

Começar com preço mensal por plano. Permitir exceções comerciais por empresa registradas pelo proprietário, como já acontece no fluxo manual. Oferecer cobrança anual depois que o preço anual ou desconto for decidido. Reservar o ciclo personalizado para contratos excepcionais, nunca como opção padrão de checkout.

Os preços mensais oficiais, a condição anual e qualquer taxa de implantação ainda precisam ser definidos. O sistema não deve divulgar um preço presumido.

### Teste, atraso e cancelamento

Oferecer três durações de teste, 7, 15 ou 30 dias. Para contratação direta no Cloud, usar 7 dias como padrão. Em uma negociação acompanhada, o Platform Owner escolhe 7, 15 ou 30 dias conforme o combinado com a empresa.

O teste começa quando a empresa recebe acesso ao ambiente, para que os dias concedidos possam ser usados. A extensão do teste exige uma escolha explícita do Platform Owner. Durante a fase manual, o proprietário registra as datas em `/owner`. A tela atual aceita datas, mas ainda não apresenta as opções de duração. A contratação direta com provisionamento automático também ainda não está disponível, então o padrão de 7 dias será aplicado quando esse fluxo for construído.

O fim do teste não deve iniciar uma cobrança automática enquanto a operação continuar manual. No futuro, qualquer conversão automática para plano pago dependerá de um fluxo de contratação com preço e forma de pagamento informados pela empresa.

Preservar a regra atual de atraso sem carência além do período pago. Se o produto quiser uma tolerância adicional no futuro, definir sua duração e os avisos antes de habilitá-la. Manter cancelamento ao fim do período. Evitar pró-rata ou reembolso automático até que essas regras sejam aprovadas e implementadas. Ao vencer ou cancelar, preservar o login de consulta e os dados, conforme a regra atual.

### Escala e uso de recursos

O plano Escala está sem teto de pessoas e de canais no catálogo atual. Isso não deve ser anunciado como uso ilimitado de infraestrutura ou IA. Antes de publicar o plano, definir limites de uso de IA, mensagens, armazenamento e suporte, ou declarar claramente o que permanece sujeito ao uso razoável e à capacidade contratada.

## Decisões comerciais que faltam

| Decisão | Recomendação inicial | Estado |
| --- | --- | --- |
| Preço mensal de Essencial, Profissional e Escala | Definir pelo proprietário após estimar custo por empresa e margem | Em aberto |
| Preço e desconto anual | Adiar até definir preços mensais e validar operação | Em aberto |
| Duração do teste | 7 dias no fluxo direto; o Platform Owner pode escolher 7, 15 ou 30 dias em negociação acompanhada | Proposta definida |
| Carência após fim do período pago | Manter zero dias adicionais, como na ADR atual | Recomendado |
| Limites de uso no plano Escala | Definir antes de usar a palavra “ilimitado” | Em aberto |
| Efeito de mudança de plano para quem já assina | Aplicar na renovação, com migração explícita disponível | Recomendado |
| Gateway, notas fiscais, reembolsos e tratamento de disputa | Decidir depois do modelo comercial e validar os requisitos aplicáveis | Em aberto |

## Etapas antes de cobrar automaticamente

1. O proprietário valida preços, teste, limites do plano Escala e regras de atraso.
2. Implementar catálogo local editável e versões de plano que preservem os termos de assinaturas existentes.
3. Manter a operação manual e conferir a jornada do Platform Owner e da empresa.
4. Escolher o provedor e definir checkout, tentativas de cobrança, idempotência, webhooks, conciliação, cancelamento e tratamento de falhas.
5. Integrar o portal da empresa somente depois de existir uma regra aprovada para alterações, cancelamentos e acesso aos dados.

A decisão do provedor fica para depois da validação comercial. Esta proposta não escolhe Stripe, Asaas ou outro gateway e não inicia transações.
