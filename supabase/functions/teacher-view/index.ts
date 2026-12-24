import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = "https://chuyenpahm.github.io";
const responseHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: responseHeaders });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && origin !== allowedOrigin) {
    return respond({ error: "Origin is not allowed." }, 403);
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: responseHeaders });
  }
  if (request.method !== "POST") {
    return respond({ error: "Method not allowed." }, 405);
  }

  let input: { code?: unknown };
  try {
    input = await request.json();
  } catch {
    return respond({ error: "A valid JSON request is required." }, 400);
  }

  if (!input || typeof input !== "object" || typeof input.code !== "string") {
    return respond({ error: "Mã xem không hợp lệ." }, 400);
  }
  const code = input.code.trim().toUpperCase();
  if (!/^[0-9A-F]{32}$/.test(code)) {
    return respond({ error: "Mã xem không hợp lệ." }, 400);
  }

  const projectUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!projectUrl || !serviceRoleKey) {
    console.error("Teacher viewer is missing Supabase server configuration.");
    return respond({ error: "Dịch vụ xem lời chúc chưa được cấu hình." }, 503);
  }

  const supabase = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: access, error: accessError } = await supabase
    .from("event_teacher_view_codes")
    .select("event_id")
    .eq("code", code)
    .maybeSingle();
  if (accessError) {
    console.error("Teacher view code lookup failed:", accessError.message);
    return respond({ error: "Không thể kiểm tra mã xem lúc này." }, 500);
  }
  if (!access) return respond({ error: "Mã xem không đúng hoặc đã hết hiệu lực." }, 401);

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("teacher_name")
    .eq("id", access.event_id)
    .single();
  if (eventError) {
    console.error("Teacher view event lookup failed:", eventError.message);
    return respond({ error: "Không thể tải lời chúc lúc này." }, 500);
  }

  const { data: wishes, error: wishesError } = await supabase
    .from("wishes")
    .select("sender,message,photo_path,position,created_at")
    .eq("event_id", access.event_id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (wishesError) {
    console.error("Teacher view wishes lookup failed:", wishesError.message);
    return respond({ error: "Không thể tải lời chúc lúc này." }, 500);
  }

  const visibleWishes = [];
  for (const wish of wishes) {
    let photoUrl: string | null = null;
    if (wish.photo_path) {
      const { data: signedPhoto, error: photoError } = await supabase.storage
        .from("birthday-photos")
        .createSignedUrl(wish.photo_path, 3600);
      if (photoError) {
        console.error("Teacher view photo signing failed:", photoError.message);
        return respond({ error: "Không thể tải ảnh lời chúc lúc này." }, 502);
      }
      photoUrl = signedPhoto.signedUrl;
    }

    visibleWishes.push({
      sender: wish.sender,
      message: wish.message,
      photo_url: photoUrl,
      position: wish.position,
      created_at: wish.created_at,
    });
  }

  return respond({ teacher_name: event.teacher_name, wishes: visibleWishes });
});
