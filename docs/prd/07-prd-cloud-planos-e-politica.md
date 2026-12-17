---
type: prd
project: Clientix
status: proposta-comercial-inicial
last_updated: 2026-12-16
---

# Planos e política comercial do Cloud, revenda e White Label

Este documento consolida os valores iniciais e as regras comerciais acordadas para orientar o produto e atualizar o curso. São referências comerciais iniciais; a operação continua manual nesta fase. Este documento não inicia cobranças nem integra um gateway.

## Modelos de operação

No Clientix Cloud operado pelo projeto, cada empresa contratante tem uma assinatura própria por tenant. Os preços Cloud desta proposta são cobrados por empresa e por mês.

Em uma instalação self-host, a licença `ACT_...` autoriza a instalação inteira. O revendedor opera a infraestrutura, decide se cobra as próprias empresas clientes e define os termos comerciais que oferece a elas. A licença de instalação e uma assinatura Cloud por tenant são produtos diferentes, conforme [ADR-0005](../adr/0005-cloud-direto-e-assinatura-por-tenant.md) e [ADR-0004](../adr/0004-cobranca-do-revendedor.md).

A política comercial do Clientix Cloud é administrada pelo projeto. Cada instalação tem seu próprio catálogo de planos para as empresas que administra, sem alterar o catálogo de outras instalações. O proprietário da instalação configura valores mensais e anuais em `/admin/plans`; a tela `/owner` usa esses preços como sugestões editáveis para cada empresa. A cobrança segue manual.

## Preços iniciais de referência

| Oferta             | Valor de referência | Unidade e condições                                             |
| ------------------ | ------------------: | --------------------------------------------------------------- |
| Cloud Essencial    |              R$ 197 | Por empresa, por mês                                            |
| Cloud Profissional |              R$ 397 | Por empresa, por mês                                            |
| Revenda Start      |              R$ 697 | Por ano, instalação própria, capacidade de até 3 empresas       |
| Revenda Pro        |         R$ 1.490,90 | Por ano, instalação própria, capacidade de até 10 empresas      |
| White Label        |           A definir | Anual, nível premium, quantidade ilimitada de empresas clientes |

Os valores Cloud e os dois valores anuais de revenda são hipóteses comerciais iniciais aprovadas para orientar o material e a implementação. A quantidade de empresas incluídas na revenda deve ser escolhida na contratação dentro do limite do nível: até 3 no Start ou até 10 no Pro. A contratação acima da capacidade requer troca de nível ou acordo próprio. O preço do White Label permanece em aberto e deve ficar acima do Revenda Pro.

### Custos de infraestrutura e serviços na revenda

A anuidade de revenda paga ao Clientix cobre a licença e a capacidade contratada. Ela **não inclui VPS, hospedagem gerenciada, domínio, DNS, SSL, armazenamento, backups, monitoramento, e-mail, WhatsApp/API, BSP, gateway de pagamento, provedores de IA ou outros serviços externos**.

O revendedor contrata, paga e administra a VPS e os serviços externos necessários à própria instalação. Pode definir e combinar com as empresas clientes como repassará esses custos. O White Label segue a mesma responsabilidade: a quantidade de empresas não tem limite comercial, mas a infraestrutura e a capacidade física da VPS continuam sob responsabilidade do parceiro.

### Inteligência artificial

Os planos Cloud Essencial e Profissional não têm teto de gasto ou de uso de IA incluído na mensalidade do Clientix. A empresa escolhe se usará IA e qual provedor conectará. O consumo do provedor é cobrado separadamente pelo próprio fornecedor, conforme a conta e as credenciais usadas; não está incluído no preço Cloud.

Na revenda, quem fornece as credenciais do provedor de IA paga esse fornecedor e administra eventual repasse. Se a empresa cliente conectar credenciais próprias, ela paga o provedor diretamente. A mesma regra vale para White Label. Ausência de teto no plano Clientix não significa IA gratuita.

## Testes gratuitos

O teste gratuito padrão do Cloud dura **7 dias**. O Platform Owner pode selecionar **7, 15 ou 30 dias** conforme o combinado com cada empresa. O Owner também pode começar uma assinatura ativa sem teste quando houver acordo para isso.

O período começa quando a empresa é criada e o convite inicial é emitido. O cadastro e o acompanhamento seguem manuais: ao fim do teste, o Owner atualiza o status e o período conforme o acordo. Não há conversão para plano pago nem cobrança automática. A contratação direta futura deve usar 7 dias como padrão. A seleção administrativa de duração está implementada no PR #36.

## Estado atual da cobrança

A tela `/owner` permite atribuir um plano, registrar preço negociado por empresa, moeda, ciclo, período e estado da assinatura. O preço e o estado são administrados manualmente. A assinatura admite ciclos mensal, anual ou personalizado. Não há checkout, faturas, cobrança automática ou portal de autoatendimento.

O catálogo inicial contém identificadores técnicos como Essencial (`standard`), Profissional (`pro`) e Escala (`enterprise`). Essencial e Profissional começam com sugestões de R$ 197/mês e R$ 397/mês; os valores anuais seguem sem configuração inicial. O Owner pode ajustar o preço acordado de cada empresa. O catálogo de assinaturas por tenant é independente da licença `ACT_...`: Revenda Start/Pro e White Label continuam controlando a instalação inteira e a capacidade de empresas, com VPS e serviços externos por conta do revendedor.

## Regras de acesso, atraso e cancelamento

- A assinatura Cloud vale para uma organização dentro da instalação.
- Uma assinatura ativa vale até o fim do período registrado.
- O teste termina na data registrada para o fim do teste ou do período, o que ocorrer primeiro.
- O atraso não ganha dias adicionais além do período pago.
- O cancelamento agendado mantém o acesso até o fim do período.
- Depois do vencimento, o acesso aos dados existentes continua; ações protegidas por cota deixam de aceitar novos usos. Os dados não são removidos.
- Empresas sem assinatura registrada permanecem compatíveis e sem cobrança até serem explicitamente vinculadas a um plano.
- Nenhuma cobrança automática começa ao terminar um teste durante a operação manual.

## Catálogo e mudanças de plano

Cada instalação configura seus próprios planos e preços para os tenants que administra. No Cloud Clientix, o operador do Cloud configura o catálogo. Em self-host, o catálogo do revendedor não altera a tabela de preços do Cloud nem o catálogo de qualquer outra instalação.

A tela `/admin/plans` permite alterar os preços sugeridos, limites e recursos dos slugs existentes. Cada alteração comercial ou de quota cria uma revisão imutável. A assinatura grava a revisão aceita; mudanças posteriores no catálogo não alteram empresas vigentes. Uma nova assinatura ou renovação (novo início de período) adota a revisão atual. Preços do catálogo são apenas referências: o Owner registra manualmente o valor negociado em cada assinatura. Nenhum gateway ou cobrança automática é iniciado.

## Decisões ainda em aberto

| Decisão                                                                    | Estado                                                                               |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Preço inicial Cloud Essencial (R$ 197/mês) e Profissional (R$ 397/mês)     | Definido como referência inicial; cobrança manual                                    |
| Teste gratuito de 7 dias, com opções de 15 e 30                            | Definido; seleção pelo Owner disponível no PR #36                                    |
| Teto de IA nos planos Cloud                                                | Não haverá teto no plano; custo do provedor é separado                               |
| Revenda Start (R$ 697/ano, até 3 empresas) e Pro (R$ 1.490,90/ano, até 10) | Definidos como referências iniciais; VPS e serviços externos por conta do revendedor |
| White Label anual, acima do Revenda Pro e sem limite comercial de empresas | Direção definida; preço a definir e infraestrutura por conta do parceiro             |
| Editor de catálogo por instalação e versionamento de planos                | Implementado; preços sugeridos e revisões aceitas ficam separados                    |
| Gateway, checkout, notas fiscais, reembolsos, disputa e inadimplência      | Decidir e validar antes de automatizar pagamentos                                    |

## Próximas etapas antes da cobrança automática

1. Manter cobrança manual enquanto são definidos contratos, comunicação de preços e responsabilidade por serviços externos.
2. Conferir a jornada de criação, teste, alteração de plano, renovação, vencimento e cancelamento para Cloud e revendedores.
3. Só então escolher o provedor e implementar checkout, idempotência, webhooks, conciliação, tentativas, cancelamento e tratamento de falhas.
4. Validar requisitos fiscais, contratuais e de proteção ao consumidor antes de processar pagamentos reais.

Esta proposta não escolhe um gateway, não cria cobrança automática e não altera a licença MIT.
