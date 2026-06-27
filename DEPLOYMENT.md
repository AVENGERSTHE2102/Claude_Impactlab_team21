# Azure Deployment

JeevSamveda Setu has two runtime processes:

- `web`: Next.js app and API routes, started with `npm run start`
- `worker`: WhatsApp WebJS daemon, started with `npm run worker`

Deploy both from the same Docker image. The worker must have persistent storage mounted at `/app/.wwebjs_auth`, otherwise the WhatsApp QR session is lost on every restart.

## Recommended Azure Shape

Use Azure Container Apps:

- Azure Container Registry for the image
- One Container App for the web service
- One Container App for the WhatsApp worker
- Azure Files mounted into the worker at `/app/.wwebjs_auth`
- Supabase/Postgres as the database, using `supabase/schema.sql`

## Build And Push

```bash
az acr build \
  --registry <acr-name> \
  --image jeevsamveda-setu:latest \
  .
```

## Environment

Set these on both apps:

```bash
ANTHROPIC_API_KEY=...
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SARVAM_API_KEY=...        # optional voice STT
GROQ_API_KEY=...          # optional fallback STT
```

Set these on the worker:

```bash
APP_URL=https://<web-app-url>
WA_IMPL=webjs
WA_INTERCEPT=all
PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
```

## Create Apps

Web:

```bash
az containerapp create \
  --name jeevsamveda-web \
  --resource-group <rg> \
  --environment <container-app-env> \
  --image <acr-login-server>/jeevsamveda-setu:latest \
  --target-port 3000 \
  --ingress external \
  --command npm \
  --args run start
```

Worker:

```bash
az containerapp create \
  --name jeevsamveda-worker \
  --resource-group <rg> \
  --environment <container-app-env> \
  --image <acr-login-server>/jeevsamveda-setu:latest \
  --ingress disabled \
  --min-replicas 1 \
  --max-replicas 1 \
  --command npm \
  --args run worker
```

Attach Azure Files to the worker and mount it at:

```text
/app/.wwebjs_auth
```

Keep worker replicas at exactly `1`; WhatsApp Web sessions should not be shared by multiple workers.

## Verify

```bash
curl https://<web-app-url>/api/stats
curl https://<web-app-url>/api/wa/status
```

Then open worker logs and scan the QR code once:

```bash
az containerapp logs show \
  --name jeevsamveda-worker \
  --resource-group <rg> \
  --follow
```
