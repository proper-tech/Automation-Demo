import type { Metadata } from "next";
import Link from "next/link";
import LegalShell, { Contact, langOf } from "../LegalShell";

export const metadata: Metadata = { title: "Terms of Service · Үйлчилгээний нөхцөл · Агент Про" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TermsPage({ searchParams }: Props) {
  const lang = await langOf(searchParams);
  return lang === "en" ? <English /> : <Mongolian />;
}

function English() {
  return (
    <LegalShell lang="en" path="/terms" title="Terms of Service">
      <p>
        These terms apply when you use Agent Pro (&quot;Агент Про&quot;, &quot;the service&quot;). By creating an account
        you agree to them. If you do not agree, do not use the service.
      </p>

      <h2>1. The service</h2>
      <p>
        Agent Pro helps real estate agents manage listings, clients and viewings, and publish listings to Facebook Pages
        they manage. Some features (AI descriptions) use monthly credits and may be limited.
      </p>

      <h2>2. Your account</h2>
      <ul>
        <li>You must be at least 18 and give accurate account details.</li>
        <li>Keep your password private. You are responsible for activity under your account.</li>
        <li>You may delete your account at any time in Settings.</li>
      </ul>

      <h2>3. Your content</h2>
      <ul>
        <li>You own the listings, photos, client records and posts you create. You give us permission to store, process and display them only to run the service for you, including publishing them to Facebook when you ask.</li>
        <li>You confirm you have the right to publish your listings and photos, and that listings are truthful and not misleading.</li>
        <li>You are responsible for the client information you record and for following Mongolian law on personal data.</li>
      </ul>

      <h2>4. Facebook</h2>
      <ul>
        <li>You may connect only Facebook Pages you are allowed to manage. Posts you publish through the service must follow Meta&apos;s Terms and Community Standards.</li>
        <li>The service posts only when you press Publish (Нийтлэх) or schedule a post. You can disconnect at any time.</li>
        <li>We are not responsible for Facebook outages, changes to Meta&apos;s API, or actions Meta takes on your Page.</li>
      </ul>

      <h2>5. Acceptable use</h2>
      <p>Do not use the service to post spam, fake or illegal listings, to harass anyone, or to try to break or overload the service.</p>

      <h2>6. AI features</h2>
      <p>AI-written descriptions can contain mistakes. Check every description before you publish it.</p>

      <h2>7. Availability and liability</h2>
      <p>
        The service is provided &quot;as is&quot;. We work to keep it running and your data safe, but we do not promise it
        will be uninterrupted or error-free. To the extent the law allows, we are not liable for indirect losses such as
        lost sales or lost data.
      </p>

      <h2>8. Ending use</h2>
      <p>You can stop using the service and delete your account at any time. We may suspend accounts that break these terms.</p>

      <h2>9. Privacy</h2>
      <p>How we handle data is described in our <Link href="/privacy?lang=en">Privacy Policy</Link>.</p>

      <h2>10. Changes and law</h2>
      <p>We may update these terms and will change the date above when we do. These terms are governed by the laws of Mongolia.</p>

      <h2>11. Contact</h2>
      <p><Contact lang="en" /></p>
    </LegalShell>
  );
}

function Mongolian() {
  return (
    <LegalShell lang="mn" path="/terms" title="Үйлчилгээний нөхцөл">
      <p>
        Энэ нөхцөл Агент Про (цаашид &quot;үйлчилгээ&quot;)-г ашиглахад үйлчилнэ. Бүртгэл үүсгэснээр та нөхцөлийг
        зөвшөөрнө. Зөвшөөрөхгүй бол үйлчилгээг бүү ашиглаарай.
      </p>

      <h2>1. Үйлчилгээ</h2>
      <p>
        Агент Про нь агентуудад зар, үйлчлүүлэгч, үзлэгээ хөтлөх, өөрийн удирддаг Facebook Page руу зар нийтлэхэд
        тусална. Зарим боломж (AI тайлбар) сарын кредитээр хязгаарлагдана.
      </p>

      <h2>2. Таны бүртгэл</h2>
      <ul>
        <li>Та 18 нас хүрсэн байх, бүртгэлийн мэдээллээ үнэн зөв оруулах ёстой.</li>
        <li>Нууц үгээ бусдад бүү өг. Бүртгэлээр тань хийгдсэн үйлдлийг та хариуцна.</li>
        <li>Тохиргоо хэсгээс бүртгэлээ хэзээ ч устгаж болно.</li>
      </ul>

      <h2>3. Таны контент</h2>
      <ul>
        <li>Таны оруулсан зар, зураг, үйлчлүүлэгчийн бүртгэл, пост таных хэвээр. Бид тэдгээрийг зөвхөн танд үйлчилгээ үзүүлэх, таны хүсэлтээр Facebook-т нийтлэх зорилгоор хадгалж, боловсруулна.</li>
        <li>Зар, зургаа нийтлэх эрхтэй, зар үнэн зөв, төөрөгдүүлэхгүй гэдгийг та баталгаажуулна.</li>
        <li>Үйлчлүүлэгчийн мэдээллийг хадгалахдаа Монгол Улсын хувь хүний мэдээлэл хамгаалах хуулийг дагах нь таны үүрэг.</li>
      </ul>

      <h2>4. Facebook</h2>
      <ul>
        <li>Зөвхөн удирдах эрхтэй Page-ээ холбоно. Нийтлэх пост тань Meta-гийн нөхцөл, Олон нийтийн журмыг дагах ёстой.</li>
        <li>Үйлчилгээ зөвхөн таныг «Нийтлэх» эсвэл хуваарь тохируулахад пост хийнэ. Хэзээ ч салгаж болно.</li>
        <li>Facebook-ийн доголдол, Meta API-ийн өөрчлөлт, Meta-гийн таны Page-д авах арга хэмжээг бид хариуцахгүй.</li>
      </ul>

      <h2>5. Хориглох зүйл</h2>
      <p>Спам, хуурамч эсвэл хууль бус зар нийтлэх, бусдыг дарамтлах, үйлчилгээг эвдэх, ачааллах оролдлого хийхийг хориглоно.</p>

      <h2>6. AI боломж</h2>
      <p>AI-ийн бичсэн тайлбарт алдаа гарч болно. Нийтлэхийн өмнө заавал шалгаарай.</p>

      <h2>7. Хүртээмж, хариуцлага</h2>
      <p>
        Үйлчилгээг &quot;байгаа байдлаар нь&quot; үзүүлнэ. Бид тасралтгүй ажиллуулж, өгөгдлийг тань хамгаалахыг хичээх
        боловч ямар ч доголдолгүй гэж баталгаажуулахгүй. Хуулиар зөвшөөрөгдөх хэмжээнд шууд бус хохирлыг (алдсан
        борлуулалт, өгөгдөл) хариуцахгүй.
      </p>

      <h2>8. Ашиглалт зогсоох</h2>
      <p>Та хэзээ ч ашиглахаа зогсоож, бүртгэлээ устгаж болно. Нөхцөл зөрчсөн бүртгэлийг бид түр хааж болно.</p>

      <h2>9. Нууцлал</h2>
      <p>Өгөгдлийг хэрхэн боловсруулахыг <Link href="/privacy">Нууцлалын бодлого</Link>-д тайлбарласан.</p>

      <h2>10. Өөрчлөлт, хууль</h2>
      <p>Нөхцөлийг шинэчилбэл дээрх огноог өөрчилнө. Энэ нөхцөлд Монгол Улсын хууль үйлчилнэ.</p>

      <h2>11. Холбоо барих</h2>
      <p><Contact lang="mn" /></p>
    </LegalShell>
  );
}
