import { getCareerMapTitle } from "@aitutor/shared";
import { practiceUser, practiceWork, readPracticeRequest } from "@/lib/practice-store";
import { validWork } from "@/lib/practice";

export async function POST(req: Request) {
  const body = await readPracticeRequest(req);
  const item = validWork(body);
  if (!item || !getCareerMapTitle(item.role)) return Response.json({ ok: false }, { status: 400 });
  try {
    const user = await practiceUser();
    if (!user) return Response.json({ ok: false }, { status: 401 });
    await practiceWork(user.id, item, req.method === "DELETE");
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
export const DELETE = POST;
