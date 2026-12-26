import type { Metadata } from "next";
import Link from "next/link";
import { LegalContact } from "../components/LegalContact";
import { legalInfo } from "@/lib/legal";
import { ThemeToggle } from "../components/ThemeToggle";

// Public: this address goes into Meta → App settings → Basic → User data deletion → Data deletion instructions URL.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Data Deletion · Мэдээлэл устгуулах · Агент Про" };

export default function DataDeletionPage() {
  const { name, email } = legalInfo();
  return (
    <main className="public">
      <div className="pub-top"><ThemeToggle /></div>
      <article className="pub-card legal">
        <nav className="legal-nav" aria-label="Language">
          <a href="#mn">Монгол</a>
          <a href="#en">English</a>
        </nav>
        <section id="mn" lang="mn">
          <h1>Мэдээлэл устгуулах заавар</h1>
          <h2>Зөвхөн Facebook хуудсаа салгах</h2>
          <ol>
            <li>Агент Про-д нэвтэрч <strong>Чатбот</strong> хэсэгт орно.</li>
            <li>Хуудсаа сонгоод <strong>Салгах</strong> дарна.</li>
          </ol>
          <p>
            Хуудасны токен, чатботын тохиргоо, ярианы түүх шууд устана. Хэрэв өөр агент мөн адил хуудсыг холбосон бол тэр
            агент салгах хүртэл үлдэнэ. «Гараар пост» хуудсанд нэвтэрсэн бол тэнд бас <strong>Салгах</strong> дарна.
          </p>
          <h2>Бүртгэлээ бүрэн устгах</h2>
          <ol>
            <li><strong>Тохиргоо → Бүртгэлээ устгах</strong> хэсэгт орно.</li>
            <li>Нууц үгээ бичээд баталгаажуулна.</li>
          </ol>
          <p>
            Бүртгэл, холбосон хуудас, токен, яриа, зар ба зураг, үйлчлүүлэгч, үзлэг, ФБ групп, AI ашиглалтын бүртгэл шууд
            устна. Буцаах боломжгүй. Facebook дээр аль хэдийн гарсан пост тэндээ үлдэх тул Facebook-ээс өөрөө устгана.
          </p>
          <h2>Хуудас руу мессеж бичсэн хүн</h2>
          <p>
            Доорх хаяг руу хуудасны нэр болон бичсэн огноо, цагаа илгээнэ үү. Бид 30 хоногийн дотор устгаад хариу мэдэгдэнэ.
            Ярианы түүх 30 хоногийн дараа автоматаар ч устана. Агентын үйлчлүүлэгчийн бүртгэлд хадгалсан нэр, утас, мессежийг хүсэлтээр устгана.
          </p>
          <LegalContact name={name} email={email} lang="mn" />
          <p><Link href="/privacy">Нууцлалын бодлого</Link></p>
        </section>
        <hr />
        <section id="en" lang="en">
          <h1>Data deletion instructions</h1>
          <h2>Disconnect a Facebook Page only</h2>
          <ol>
            <li>Log in to Agent Pro and open <strong>Чатбот</strong> (Chatbot).</li>
            <li>Choose the Page and press <strong>Салгах</strong> (Disconnect).</li>
          </ol>
          <p>
            The Page token, chatbot settings and conversation history are deleted immediately. If another agent also
            connected the same Page, they remain until that agent disconnects it. If you logged in on the manual posting
            screen, press <strong>Салгах</strong> there too.
          </p>
          <h2>Delete your whole account</h2>
          <ol>
            <li>Open <strong>Тохиргоо → Бүртгэлээ устгах</strong> (Settings → Delete account).</li>
            <li>Enter your password and confirm.</li>
          </ol>
          <p>
            Your account, connected Pages, tokens, conversations, listings and their photos, clients, viewings, groups and
            AI usage records are deleted immediately. This cannot be undone. Posts already published stay on Facebook until
            you delete them there.
          </p>
          <h2>If you wrote to a Page</h2>
          <p>
            Email us the name of the Page and the date and time you wrote. We delete the conversation within 30 days and
            confirm by reply. Conversations are also removed automatically after 30 days. Your name, phone
            number and messages saved in the agent&apos;s client records are deleted on request.
          </p>
          <LegalContact name={name} email={email} lang="en" />
          <p><Link href="/privacy#en">Privacy Policy</Link></p>
        </section>
      </article>
    </main>
  );
}
