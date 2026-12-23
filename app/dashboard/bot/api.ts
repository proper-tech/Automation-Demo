export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Алдаа (${res.status})`);
  return data as T;
}

export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// Turns an error from Facebook or an AI company into what the agent should do about it.
export function explainError(raw: string): { text: string; reconnect: boolean } {
  const ai = /^(Gemini|Claude|ChatGPT)/.exec(raw)?.[1];
  if (ai) {
    if (/no longer available|not found|\[404\]|does not exist/i.test(raw)) {
      return { text: `${ai}: сонгосон загвар хаагдсан байна. Өөр загвар сонгоно уу.`, reconnect: false };
    }
    if (/quota|rate limit|billing|credit|exhausted|\[429\]|\[402\]/i.test(raw)) {
      return { text: `${ai}: ашиглалтын хязгаар эсвэл үлдэгдэл дууссан байна. ${ai}-ийн дансаа шалгана уу.`, reconnect: false };
    }
    if (/api.?key|authentication|permission|\[401\]|\[403\]/i.test(raw)) {
      return { text: `${ai}: API түлхүүр буруу эсвэл эрхгүй байна. Түлхүүрээ шалгаад дахин холбоно уу.`, reconnect: false };
    }
    return { text: `${ai} түр хариулсангүй. Дахин давтагдвал өөр AI сонгоно уу.`, reconnect: false };
  }
  if (/timeout|aborted/i.test(raw)) return { text: "AI хугацаандаа хариулсангүй. Дахин оролдоно уу.", reconnect: false };
  if (/access token|session|oauth|токен|permission/i.test(raw)) {
    return { text: "Facebook холболтын хугацаа дууссан эсвэл эрх дутуу байна. Дахин холбоно уу.", reconnect: true };
  }
  return { text: raw, reconnect: false };
}
