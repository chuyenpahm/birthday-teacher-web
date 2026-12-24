const siteAssets: Record<string, string> = {
  "index.html": "text/html; charset=utf-8",
  "style.css": "text/css; charset=utf-8",
  "app.js": "text/javascript; charset=utf-8",
  "config.js": "text/javascript; charset=utf-8",
};
const assetBase = "https://betxhvikswywzrqvhalo.supabase.co/storage/v1/object/public/birthday-site/f4b2c5d366ffdf6bc1a23f42109fc498";
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cache-Control": "public, max-age=300",
};
const runtime = globalThis as typeof globalThis & {
  Deno: {
    serve(handler: (request: Request) => Response | Promise<Response>): void;
  };
};

runtime.Deno.serve(async (request: Request) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { ...securityHeaders, Allow: "GET, HEAD" },
    });
  }

  const lastSegment = new URL(request.url).pathname.split("/").filter(Boolean).at(-1);
  const assetName = lastSegment && Object.hasOwn(siteAssets, lastSegment) ? lastSegment : "index.html";
  const upstream = await fetch(`${assetBase}/${assetName}`);
  if (!upstream.ok) {
    console.error(`Website asset request failed: ${assetName} (${upstream.status})`);
    return new Response("Website asset is temporarily unavailable", {
      status: 502,
      headers: securityHeaders,
    });
  }

  const body = request.method === "HEAD" ? null : await upstream.text();
  return new Response(body, {
    headers: {
      ...securityHeaders,
      "Content-Type": siteAssets[assetName],
    },
  });
});
