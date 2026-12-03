# Cognify Navigator

The Cognify Institute web platform.

Built by **COGNIFY Institute**

## AI Oral Viva — deployment

The AI Oral Viva runs inside this website on Cloudflare; merging to `main` deploys it. It needs three
Cloudflare Secrets: `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` and `DEEPGRAM_API_KEY`. Details in
**[`VIVA_DEPLOYMENT.md`](VIVA_DEPLOYMENT.md)**.


<!-- Rebuild trigger: Supabase build variables added to Cloudflare. -->
