export async function POST(req: Request) {
  try {
    const body = await req.json();
    // MVP: логируем на сервере (в терминале)
    console.log("[TAPPO_LEAD]", JSON.stringify(body));
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }
}
