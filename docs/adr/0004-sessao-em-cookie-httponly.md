# ADR-0004: Sessão em cookie httpOnly na mesma origem

## Status
Aceita · 2026-12-12

## Contexto
A interface é uma SPA. Guardar o JWT em `localStorage` o expõe a qualquer script injetado (XSS).

## Decisão
- JWT assinado em cookie `balcao_token`, `HttpOnly`, `SameSite=Lax`, `Path=/`, validade de 8 horas (um turno). `Secure` ligado por variável de ambiente quando houver TLS.
- A SPA e a API ficam na mesma origem: o Vite faz proxy de `/api` em desenvolvimento e o nginx faz o mesmo no Docker. Não há CORS a configurar.
- Senhas com `scrypt` (nativo do Node, salt aleatório, comparação em tempo constante).
- Login com limite de 10 tentativas por minuto por IP e resposta idêntica para e-mail inexistente e senha errada, gastando o mesmo tempo.

## Alternativas consideradas
- **Token em `localStorage` + header `Authorization`**: comum, mas vulnerável a XSS. Rejeitada.
- **Sessão em tabela no banco**: revogação imediata de sessões específicas, mas mais estado. Desnecessária porque a ADR-0003 já revoga o acesso de usuários desativados a cada requisição.

## Consequências
- `SameSite=Lax` e a ausência de rotas mutáveis em `GET` protegem contra CSRF no cenário de mesma origem.
- Para separar front e API em domínios diferentes seria preciso revisar `SameSite`, CORS com credenciais e um token anti-CSRF.
