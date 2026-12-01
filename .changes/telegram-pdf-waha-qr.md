---
impacto: nada_mudou
secao: corrigido
titulo: PDFs no Telegram e erros ao conectar WhatsApp por QR
---

Arquivos do Storage local agora são enviados ao Telegram como upload MTProto, inclusive em instalações com endereço HTTP privado; PDFs recebidos também mantêm o tipo `application/pdf` quando o Telegram fornece um MIME genérico. No WhatsApp, a tela permite gerar um novo QR quando a sessão fica presa em preparação, e a exclusão remove a sessão com a operação DELETE do WAHA; falhas no transporte preservam o canal para nova tentativa. O WAHA foi atualizado para a versão 2026.8.2 com busca automática da revisão atual do WhatsApp Web, corrigindo pareamentos que ficavam em `STARTING` sem QR.
