export function GET() {
  return Response.json({ ok: true, app: "piket-zero", time: new Date().toISOString() });
}
