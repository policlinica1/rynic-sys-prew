# RUNIC.SYS Cloud AI

The GitHub Pages frontend stays static. This Worker is the server-side bridge to Cloudflare Workers AI; no provider token or secret is shipped to the browser.

## Deploy

1. Create a free Cloudflare account and open Workers & Pages.
2. Enable Workers AI for your account.
3. On a PC with Node.js installed, clone this repository and run from its root:
   \`npx wrangler login\`
   \`npx wrangler deploy\`
4. Copy the deployed \`https://runic-sys-ai.<your-subdomain>.workers.dev\` address.
5. Open RUNIC.SYS → AI Lab, paste the address into **Облачный ИИ**, then press **Подключить ИИ**.

The Worker uses the Workers AI binding and \`@cf/meta/llama-3.1-8b-instruct\`. Cloudflare account limits and model availability apply; unlimited free inference is not promised.

## Security

- Only the RUNIC.SYS GitHub Pages origin and local development origins are allowed.
- Prompt length is capped at 3,000 characters; profile context is bounded.
- No provider API key is placed in frontend code.
- The Worker URL is not a secret. Add Cloudflare rate limiting/Turnstile if public abuse becomes a concern.
