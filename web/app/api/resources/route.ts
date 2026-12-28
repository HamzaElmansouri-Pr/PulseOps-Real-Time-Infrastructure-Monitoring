import { parseResources } from "../../resources";

export async function GET(request: Request) {
  const minutes = Number(new URL(request.url).searchParams.get("minutes"));
  if (![5, 15, 60].includes(minutes))
    return new Response(null, { status: 400 });
  const end = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    query:
      '{job="pulseops",__name__=~"pulseops_resource_ratio|system_cpu_usage|up"}',
    start: String(end - minutes * 60),
    end: String(end),
    step: "5",
  });
  try {
    const response = await fetch(
      "http://127.0.0.1:9090/api/v1/query_range?" + params,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!response.ok) throw Error();
    const { data } = await response.json();
    return Response.json(parseResources(data.result, end * 1000), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
