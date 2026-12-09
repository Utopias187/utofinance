import { serviceWorkerSource } from "@/lib/pwa/service-worker";

// Prerendered at build time, so each deployment ships a worker with its own cache name.
export function GET() {
  const version = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "local";
  return new Response(serviceWorkerSource(version), {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
