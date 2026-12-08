---
impacto: capacidade_nova
secao: adicionado
titulo: Login OAuth do Instagram por empresa
---

O proprietário configura o Instagram App ID e Instagram App Secret uma única vez na instalação. O Instagram App Secret fica cifrado e separado da credencial da API Oficial da Meta; ele troca o código OAuth e valida a assinatura dos webhooks do Instagram. Cada empresa autoriza sua própria conta profissional pelo fluxo oficial do Instagram, sem colar tokens manualmente. O recebimento usa um callback compartilhado da instalação, com eventos separados por conta e tenant. O token aleatório do endpoint também é usado no handshake de verificação do webhook.
