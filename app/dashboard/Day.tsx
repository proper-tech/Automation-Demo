"use client";

import Link from "next/link";

export type DayData = { answers: { at: string; name: string; asked: string }[]; posts: { at: string; title: string }[] };

export function hello() {
  const h = new Date().getHours();
  return h < 12 ? "Өглөөний мэнд" : h < 18 ? "Өдрийн мэнд" : "Оройн мэнд";
}

// What the system did today, in one line.
export function Day({ data, botOn }: { data: DayData; botOn: boolean }) {
  const answers = data.answers.length;
  const posts = data.posts.length;
  const did = [answers > 0 && `чатбот ${answers} удаа ${posts ? "хариулж" : "хариулсан"}`, posts > 0 && `${posts} зар нийтлэгдсэн`].filter(Boolean).join(", ");
  return (
    <p className="day-line">
      <span>
        {did ? `Өнөөдөр систем таны оронд ажиллалаа: ${did}.` : "Өнөөдөр систем хийсэн ажил хараахан алга."}
        {!botOn && <> <Link href="/dashboard/bot">Чатботоо асаах</Link></>}
      </span>
    </p>
  );
}
