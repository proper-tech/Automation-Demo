import type { Metadata } from "next";
import Link from "next/link";
import { getDeletionRequest } from "@/lib/deletion";
import LegalShell, { Contact, langOf } from "../LegalShell";

export const metadata: Metadata = { title: "Data Deletion · Өгөгдөл устгах · Агент Про" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Public page: how to delete your data, plus the status page Meta links to
// after a deletion request (/data-deletion?code=<confirmation code>).
export default async function DataDeletionPage({ searchParams }: Props) {
  const sp = await searchParams;
  const lang = await langOf(searchParams);
  const code = typeof sp.code === "string" ? sp.code : "";
  const req = code ? await getDeletionRequest(code) : null;
  const en = lang === "en";

  return (
    <LegalShell
      lang={lang}
      path="/data-deletion"
      title={en ? "Data Deletion" : "Өгөгдөл устгах"}
      extraQuery={code ? `code=${encodeURIComponent(code)}` : ""}
    >
      {code && (
        <div className="legal-status" role="status">
          {req ? (
            en ? (
              <>
                <b>Request {req.code}: completed.</b> Received {req.requestedAt.slice(0, 10)}. Our server holds no
                Facebook data for your account, so there was nothing left to delete. To remove the copy of your
                Facebook login kept in your own browser, open the app and press &quot;Disconnect&quot;, or clear this
                site&apos;s data in your browser.
              </>
            ) : (
              <>
                <b>Хүсэлт {req.code}: дууссан.</b> Хүлээн авсан: {req.requestedAt.slice(0, 10)}. Манай серверт таны
                Facebook мэдээлэл хадгалагдаагүй тул устгах зүйл үлдээгүй. Хөтөч дээрх Facebook нэвтрэлтийн хуулбараа
                устгахын тулд апп дээр «Салгах» дарах эсвэл хөтчөөсөө энэ сайтын өгөгдлийг цэвэрлэнэ үү.
              </>
            )
          ) : en ? (
            <>No deletion request was found for code &quot;{code}&quot;. Check the code, or contact us below.</>
          ) : (
            <>&quot;{code}&quot; кодтой устгах хүсэлт олдсонгүй. Кодоо шалгах эсвэл бидэнтэй холбогдоно уу.</>
          )}
        </div>
      )}

      {en ? (
        <>
          <p>You can delete your data yourself at any time. There are three parts to it.</p>

          <h2>1. Delete your Agent Pro account and all its data</h2>
          <ol>
            <li>Log in and open <b>Settings</b> (Тохиргоо) in the left menu.</li>
            <li>Scroll to <b>Delete account</b> (Бүртгэл устгах), enter your password and confirm.</li>
          </ol>
          <p>
            This immediately and permanently deletes your account, listings and their photos, clients, viewings, AI
            usage history and login sessions. Backup copies are overwritten within 30 days.
          </p>

          <h2>2. Disconnect Facebook in Agent Pro</h2>
          <p>
            Open <b>Facebook post</b> (Facebook пост) and press <b>Disconnect</b> (Салгах). This removes your Facebook
            access token from your browser. We never stored it on our server.
          </p>

          <h2>3. Remove Agent Pro from Facebook</h2>
          <ol>
            <li>On Facebook, go to <b>Settings &amp; privacy → Settings → Business integrations</b> (on some accounts: <b>Apps and websites</b>).</li>
            <li>Find <b>Агент Про</b>, select <b>Remove</b>, and tick the option to delete data if offered.</li>
          </ol>
          <p>
            Facebook then sends us a deletion request and gives you a confirmation code. You can check its status on
            this page with that code. Posts already published on your Page stay there until you delete them on Facebook.
          </p>

          <h2>Can&apos;t log in?</h2>
          <p>
            Email <Contact lang="en" /> from the address on your account and ask us to delete it. We do it within 30
            days and confirm by email.
          </p>
          <p>
            See also our <Link href="/privacy?lang=en">Privacy Policy</Link>.
          </p>
        </>
      ) : (
        <>
          <p>Та өгөгдлөө хүссэн үедээ өөрөө устгаж болно. Гурван хэсэгтэй.</p>

          <h2>1. Агент Про бүртгэл, бүх өгөгдлөө устгах</h2>
          <ol>
            <li>Нэвтрээд зүүн цэсний <b>Тохиргоо</b> руу орно.</li>
            <li><b>Бүртгэл устгах</b> хэсэгт нууц үгээ оруулж баталгаажуулна.</li>
          </ol>
          <p>
            Ингэхэд бүртгэл, зарууд ба зургууд, үйлчлүүлэгч, үзлэг, AI хэрэглээний түүх, нэвтрэлтүүд шууд, бүрмөсөн
            устна. Нөөц хуулбар 30 хоногийн дотор дарагдана.
          </p>

          <h2>2. Агент Про дээр Facebook-ээ салгах</h2>
          <p>
            <b>Facebook пост</b> хуудсанд <b>Салгах</b> дарна. Ингэхэд Facebook токен тань хөтчөөс устна. Бид түүнийг
            серверт хэзээ ч хадгалаагүй.
          </p>

          <h2>3. Facebook дээрээс Агент Про-г хасах</h2>
          <ol>
            <li>Facebook дээр <b>Settings &amp; privacy → Settings → Business integrations</b> (зарим бүртгэлд <b>Apps and websites</b>) руу орно.</li>
            <li><b>Агент Про</b>-г олж <b>Remove</b> дарж, өгөгдөл устгах сонголт байвал чагтална.</li>
          </ol>
          <p>
            Facebook бидэнд устгах хүсэлт илгээж, танд баталгаажуулах код өгнө. Тэр кодоор энэ хуудсанд төлөвөө шалгана.
            Page дээр аль хэдийн нийтэлсэн постууд Facebook дээр устгах хүртэл үлдэнэ.
          </p>

          <h2>Нэвтэрч чадахгүй байна уу?</h2>
          <p>
            Бүртгэлтэй имэйлээсээ <Contact lang="mn" /> руу бүртгэлээ устгуулах хүсэлт илгээнэ үү. 30 хоногийн дотор
            устгаж, имэйлээр баталгаажуулна.
          </p>
          <p>
            Мөн <Link href="/privacy">Нууцлалын бодлого</Link>-ыг үзнэ үү.
          </p>
        </>
      )}
    </LegalShell>
  );
}
