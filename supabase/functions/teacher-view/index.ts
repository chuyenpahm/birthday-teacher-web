type EdgeRuntime = typeof globalThis & {
  Deno: {
    env: { get(name: string): string | undefined };
    serve(handler: (request: Request) => Response | Promise<Response>): void;
  };
};

type TeacherEvent = { teacher_name: string };
type StoredWish = {
  sender: string;
  message: string;
  photo_path: string | null;
  position: number;
  gift_position: number | null;
  gift_x: number | null;
  gift_z: number | null;
  gift_stack: number;
  created_at: string;
};
type VisibleWish = {
  sender: string;
  message: string;
  photo_url: string | null;
  position: number;
  gift_position: number | null;
  gift_x: number | null;
  gift_z: number | null;
  gift_stack: number;
  created_at: string;
};

const runtime = globalThis as EdgeRuntime;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

runtime.Deno.serve(async (request: Request) => {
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

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return respond({ error: "A valid JSON request is required." }, 400);
  }

  if (!isRecord(input) || typeof input.code !== "string") {
    return respond({ error: "Mã xem không hợp lệ." }, 400);
  }
  const code = input.code.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
    return respond({ error: "Mã xem không hợp lệ." }, 400);
  }

  const projectUrlValue = runtime.Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = runtime.Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!projectUrlValue || !serviceRoleKey) {
    console.error("Teacher viewer is missing Supabase server configuration.");
    return respond({ error: "Dịch vụ xem lời chúc chưa được cấu hình." }, 503);
  }

  const projectUrl = projectUrlValue.replace(/\/+$/, "");
  const serviceHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  };

  const accessUrl = new URL(`${projectUrl}/rest/v1/event_teacher_view_codes`);
  accessUrl.searchParams.set("select", "event_id");
  accessUrl.searchParams.set("code", `eq.${code}`);
  accessUrl.searchParams.set("limit", "1");
  const accessResponse = await fetch(accessUrl, { headers: serviceHeaders });
  if (!accessResponse.ok) {
    console.error("Teacher view code lookup failed:", accessResponse.status);
    return respond({ error: "Không thể kiểm tra mã xem lúc này." }, 500);
  }
  const accessRows: unknown = await accessResponse.json();
  if (!Array.isArray(accessRows)) {
    console.error("Teacher view code lookup returned an invalid response.");
    return respond({ error: "Không thể kiểm tra mã xem lúc này." }, 500);
  }
  const accessRow = accessRows[0];
  if (!isRecord(accessRow) || typeof accessRow.event_id !== "string") {
    return respond({ error: "Mã xem không đúng hoặc đã hết hiệu lực." }, 401);
  }
  const eventId = accessRow.event_id;

  const eventUrl = new URL(`${projectUrl}/rest/v1/events`);
  eventUrl.searchParams.set("select", "teacher_name");
  eventUrl.searchParams.set("id", `eq.${eventId}`);
  eventUrl.searchParams.set("limit", "1");
  const eventResponse = await fetch(eventUrl, { headers: serviceHeaders });
  if (!eventResponse.ok) {
    console.error("Teacher view event lookup failed:", eventResponse.status);
    return respond({ error: "Không thể tải lời chúc lúc này." }, 500);
  }
  const eventRows: unknown = await eventResponse.json();
  const eventRow = Array.isArray(eventRows) ? eventRows[0] : null;
  if (!isRecord(eventRow) || typeof eventRow.teacher_name !== "string") {
    console.error("Teacher view event lookup returned an invalid response.");
    return respond({ error: "Không thể tải lời chúc lúc này." }, 500);
  }
  const event: TeacherEvent = { teacher_name: eventRow.teacher_name };

  const wishesUrl = new URL(`${projectUrl}/rest/v1/wishes`);
  wishesUrl.searchParams.set("select", "sender,message,photo_path,position,gift_position,gift_x,gift_z,gift_stack,created_at");
  wishesUrl.searchParams.set("event_id", `eq.${eventId}`);
  wishesUrl.searchParams.set("order", "position.asc,created_at.asc");
  const wishesResponse = await fetch(wishesUrl, { headers: serviceHeaders });
  if (!wishesResponse.ok) {
    console.error("Teacher view wishes lookup failed:", wishesResponse.status);
    return respond({ error: "Không thể tải lời chúc lúc này." }, 500);
  }
  const wishesData: unknown = await wishesResponse.json();
  if (!Array.isArray(wishesData)) {
    console.error("Teacher view wishes lookup returned an invalid response.");
    return respond({ error: "Không thể tải lời chúc lúc này." }, 500);
  }

  const wishes: VisibleWish[] = [];
  for (const wishData of wishesData) {
    if (!isRecord(wishData)) {
      console.error("Teacher view wishes lookup returned an invalid wish.");
      return respond({ error: "Không thể tải lời chúc lúc này." }, 500);
    }
    const giftPosition = wishData.gift_position;
    const giftX = wishData.gift_x;
    const giftZ = wishData.gift_z;
    const giftStack = wishData.gift_stack;
    if (
      typeof wishData.sender !== "string"
      || typeof wishData.message !== "string"
      || !(wishData.photo_path === null || typeof wishData.photo_path === "string")
      || typeof wishData.position !== "number"
      || !(giftPosition === null || (
        typeof giftPosition === "number"
        && Number.isInteger(giftPosition)
        && giftPosition >= 0
        && giftPosition <= 7
      ))
      || !(giftX === null || (
        typeof giftX === "number"
        && Number.isFinite(giftX)
        && giftX >= -8
        && giftX <= 8
      ))
      || !(giftZ === null || (
        typeof giftZ === "number"
        && Number.isFinite(giftZ)
        && giftZ >= -8
        && giftZ <= 8
      ))
      || typeof giftStack !== "number"
      || !Number.isInteger(giftStack)
      || giftStack < 0
      || giftStack > 12
      || typeof wishData.created_at !== "string"
    ) {
      console.error("Teacher view wishes lookup returned an invalid wish.");
      return respond({ error: "Không thể tải lời chúc lúc này." }, 500);
    }

    const wish: StoredWish = {
      sender: wishData.sender,
      message: wishData.message,
      photo_path: wishData.photo_path,
      position: wishData.position,
      gift_position: giftPosition,
      gift_x: giftX,
      gift_z: giftZ,
      gift_stack: giftStack,
      created_at: wishData.created_at,
    };
    let photoUrl: string | null = null;
    if (wish.photo_path) {
      const path = wish.photo_path.split("/").map(encodeURIComponent).join("/");
      const photoResponse = await fetch(
        `${projectUrl}/storage/v1/object/sign/birthday-photos/${path}`,
        {
          method: "POST",
          headers: {
            ...serviceHeaders,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ expiresIn: 3600 }),
        },
      );
      if (!photoResponse.ok) {
        console.error("Teacher view photo signing failed:", photoResponse.status);
        return respond({ error: "Không thể tải ảnh lời chúc lúc này." }, 502);
      }
      const photoData: unknown = await photoResponse.json();
      if (!isRecord(photoData) || typeof photoData.signedURL !== "string") {
        console.error("Teacher view photo signing returned an invalid response.");
        return respond({ error: "Không thể tải ảnh lời chúc lúc này." }, 502);
      }
      photoUrl = photoData.signedURL.startsWith("http")
        ? photoData.signedURL
        : `${projectUrl}/storage/v1${photoData.signedURL.startsWith("/") ? "" : "/"}${photoData.signedURL}`;
    }

    wishes.push({
      sender: wish.sender,
      message: wish.message,
      photo_url: photoUrl,
      position: wish.position,
      gift_position: wish.gift_position,
      gift_x: wish.gift_x,
      gift_z: wish.gift_z,
      gift_stack: wish.gift_stack,
      created_at: wish.created_at,
    });
  }

  return respond({ teacher_name: event.teacher_name, wishes });
});
