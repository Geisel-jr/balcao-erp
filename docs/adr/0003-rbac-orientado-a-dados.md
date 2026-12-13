# ADR-0003: Permissões como dados, checadas a cada requisição

## Status
Aceita · 2026-12-12

## Contexto
Lojas pequenas têm arranjos diferentes: num lugar o caixa também recebe mercadoria, noutro só o dono cancela venda. Perfis fixos no código obrigariam a publicar uma versão nova para cada arranjo.

## Decisão
- Catálogo de permissões no código (`products:write`, `sales:cancel`…), porque cada chave corresponde a uma rota.
- Perfis e a ligação perfil → permissões ficam no banco (`roles`, `role_permissions`) e são editáveis numa matriz na interface. Perfis personalizados podem ser criados.
- Cada rota declara a permissão exigida (`requirePermission`), checada em `preValidation`, antes de validar o corpo: quem não pode recebe 403, não 400.
- O token guarda só o id do usuário. Perfil, permissões e situação (ativo/inativo) são lidos do banco a cada requisição. Mudar um perfil ou desativar alguém vale na próxima ação, sem esperar o token expirar.
- Regras de visibilidade de linha ficam no serviço: sem `sales:read_all`, o vendedor só lista as próprias vendas, e a venda de outro responde 404 para não revelar que existe.
- Proteções contra auto-bloqueio: o administrador não desativa a si mesmo nem remove `users:manage` do próprio perfil.

## Alternativas consideradas
- **Permissões dentro do JWT**: economiza uma consulta, mas a revogação só vale quando o token expira. Rejeitada.
- **Papéis fixos (`if role === 'ADMIN'`)**: simples, mas não atende lojas com arranjos diferentes. Rejeitada.

## Consequências
- Uma consulta extra por requisição autenticada (usuário + perfil + permissões, por chave primária). Aceitável; poderia ganhar cache curto se necessário.
- O front esconde menus e botões pelas mesmas chaves, mas a API é a autoridade.
