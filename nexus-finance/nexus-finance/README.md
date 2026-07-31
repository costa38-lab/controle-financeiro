# Nexus Finance

Sistema de gestão financeira pessoal — contas, transações, orçamentos, assinaturas recorrentes, metas com cálculo automático de aporte, importação de extrato (CSV/OFX) e um assistente de IA financeira.

## Rodando localmente

```bash
npm install
cp .env.example .env        # adicione sua ANTHROPIC_API_KEY dentro do .env
npm run dev:all             # sobe o front-end (Vite) e a API local juntos
```

Acesse `http://localhost:5173`. O app funciona normalmente mesmo sem a chave — só a aba **IA financeira** depende dela.

Se preferir rodar cada parte separada:
```bash
npm run dev      # front-end
npm run server   # API local em http://localhost:8787
```

## Como os dados são guardados

Os dados (contas, transações, metas, orçamentos, assinaturas) ficam salvos no `localStorage` do navegador — por dispositivo, sem sincronização entre aparelhos. Isso mantém o projeto simples para começar. Quando quiser evoluir para múltiplos dispositivos/usuários, troque `src/lib/storage.js` por chamadas a uma API com banco de dados (Postgres, por exemplo) — o resto do app não precisa mudar, pois toda leitura/escrita já passa por esse único módulo.

## IA financeira

A aba de IA chama `/api/chat`, que roda no seu próprio servidor (nunca no navegador) e usa sua `ANTHROPIC_API_KEY` para falar com a API da Anthropic. Isso evita expor a chave publicamente. O contexto enviado ao modelo é montado a partir dos seus dados reais (saldo, metas, orçamentos, assinaturas) em `buildFinancialContext` dentro de `src/App.jsx`.

## Deploy

### Vercel (recomendado)
1. Suba este repositório no GitHub.
2. Importe o repositório na Vercel.
3. Em **Settings → Environment Variables**, adicione `ANTHROPIC_API_KEY`.
4. Deploy — a pasta `api/` já funciona como serverless functions automaticamente, sem configuração extra.

### Outras plataformas
Qualquer host que sirva um build estático (`npm run build` gera a pasta `dist/`) funciona para o front-end. Para a IA financeira funcionar, você precisa hospedar `api/chat.js` como função serverless (Netlify Functions, Cloudflare Workers, etc.) ou rodar `server.js` como um processo Node contínuo, com `ANTHROPIC_API_KEY` configurada no ambiente.

## Estrutura

```
├── api/chat.js        # proxy serverless para a API da Anthropic (produção/Vercel)
├── server.js           # mesmo proxy, rodando local em desenvolvimento
├── src/
│   ├── App.jsx          # aplicação inteira (painel, contas, transações, metas, IA...)
│   ├── lib/storage.js    # camada de persistência (hoje: localStorage)
│   ├── main.jsx
│   └── index.css
├── index.html
└── vite.config.js
```

## Próximos passos sugeridos

- Trocar `localStorage` por um backend com banco de dados real (Postgres + Prisma) para multiusuário e sincronização entre dispositivos
- Autenticação (login social, 2FA)
- Open Finance / integração bancária direta, além da importação manual de CSV/OFX
- Score de saúde financeira e simulações de cenário ("e se eu perder 20% da renda?")
