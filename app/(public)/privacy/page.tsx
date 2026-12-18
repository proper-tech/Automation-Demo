import type { Metadata } from "next";
import Link from "next/link";
import LegalShell, { Contact, langOf } from "../LegalShell";

export const metadata: Metadata = { title: "Privacy Policy · Нууцлалын бодлого · Агент Про" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PrivacyPage({ searchParams }: Props) {
  const lang = await langOf(searchParams);
  return lang === "en" ? <English /> : <Mongolian />;
}

function English() {
  return (
    <LegalShell lang="en" path="/privacy" title="Privacy Policy">
      <p>
        Agent Pro (&quot;Агент Про&quot;, &quot;we&quot;) is a web workspace for real estate agents in Mongolia. Agents keep
        their property listings, clients and viewings in one place and publish listings to the Facebook Pages they
        manage. This policy explains what data we collect, why, who we share it with, how long we keep it and how to
        delete it.
      </p>

      <h2>1. Data you give us</h2>
      <ul>
        <li><b>Account:</b> name, email address, phone number, agency name (optional) and a password. We store only a salted scrypt hash of the password, never the password itself.</li>
        <li><b>Listings:</b> property details you enter (type, price, district, address, area, rooms, description) and the photos you upload.</li>
        <li><b>Clients and viewings:</b> names, phone numbers, budgets, preferences, notes and viewing feedback that you record about your own clients. You decide what to enter and you are responsible for having a lawful reason to keep it.</li>
        <li><b>AI usage:</b> when you use the optional AI tools we record the date, feature, number of tokens and cost, so we can show your monthly credit balance.</li>
      </ul>

      <h2>2. Data we receive from Facebook</h2>
      <p>
        Connecting Facebook is optional. When you choose &quot;Log in with Facebook&quot; we ask for these permissions and
        use them only as described:
      </p>
      <table>
        <thead>
          <tr><th>Permission</th><th>What we read or do</th><th>Why</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>pages_show_list</td>
            <td>The list of Facebook Pages you manage (Page ID, name, category, profile picture) and a Page access token for each.</td>
            <td>So you can choose which of your Pages to publish a listing to.</td>
          </tr>
          <tr>
            <td>pages_manage_posts</td>
            <td>Create posts (text, link, photos) on a Page you selected, schedule them, and cancel a scheduled post.</td>
            <td>To publish your listing to your Page when you press &quot;Publish&quot; (Нийтлэх). We never post without your action.</td>
          </tr>
          <tr>
            <td>pages_read_engagement</td>
            <td>Read your Page&apos;s details, the link to a post you just published, and your Page&apos;s scheduled posts.</td>
            <td>To show your Pages, give you a link to the new post and list scheduled posts so you can cancel them.</td>
          </tr>
        </tbody>
      </table>
      <p>
        We also receive your Facebook user ID and name to show which account is connected.
      </p>
      <p>
        <b>Where Facebook data is kept:</b> we do <b>not</b> store your Facebook access tokens, user ID, Page list or posts
        in our database. After login, your user access token is handed to your browser once and kept in your
        browser&apos;s local storage on that device only. Each time you post, your browser sends the Page token to our
        server, which forwards it to Facebook and does not keep it. Pressing &quot;Disconnect&quot; (Салгах) removes the
        token from your browser.
      </p>
      <p>
        We do not use Facebook data for advertising, we do not sell it, we do not build profiles from it and we do not
        share it with anyone other than Meta itself.
      </p>

      <h2>3. Data collected automatically</h2>
      <ul>
        <li>A login cookie (<code>agent_session</code>) that keeps you signed in for up to 30 days. We store only a hash of it.</li>
        <li>Short-lived cookies used during Facebook login to protect against forged requests (deleted within 10 minutes).</li>
        <li>Your text size preference, stored in your browser.</li>
        <li>Standard server logs (IP address, time, requested page) kept by our hosting provider for security.</li>
      </ul>
      <p>We do not use advertising or analytics trackers.</p>

      <h2>4. How we use data</h2>
      <ul>
        <li>To run your workspace: show your listings, clients, viewings and reminders.</li>
        <li>To publish listings to your Facebook Pages when you ask us to.</li>
        <li>To show a public listing page (<code>/p/…</code>) with the listing and your name and phone number, but only for listings you mark as ready, posted or sold, so you can send it to clients.</li>
        <li>To generate listing descriptions and improve photos when you press the AI buttons.</li>
        <li>To keep the service secure and to answer your support requests.</li>
      </ul>

      <h2>5. Who we share data with</h2>
      <ul>
        <li><b>Meta Platforms</b>: the posts and photos you publish, sent to the Facebook Page you selected.</li>
        <li><b>Anthropic</b>: only when you press &quot;Write description with AI&quot;, we send that listing&apos;s details and up to 3 of its photos to Anthropic&apos;s Claude API to write the text. Anthropic does not use API data to train its models.</li>
        <li><b>Our hosting provider</b>, which stores the data on our behalf.</li>
        <li>Authorities, if the law requires it.</li>
      </ul>
      <p>We never sell personal data.</p>

      <h2>6. How long we keep data</h2>
      <p>
        We keep your account and workspace data until you delete it or delete your account. When you delete a listing,
        client or viewing, it is removed right away. When you delete your account, all of your data is removed right
        away, except copies in backups, which are overwritten within 30 days.
      </p>

      <h2>7. Your choices and rights</h2>
      <ul>
        <li>See and correct your data at any time in the app (Settings, My listings, Clients).</li>
        <li>Disconnect Facebook in the app, and remove the app in Facebook: Settings &amp; privacy → Settings → Business integrations (or Apps and websites).</li>
        <li>Delete your account and all data: Settings → Delete account. See <Link href="/data-deletion?lang=en">Data Deletion</Link>.</li>
        <li>Ask us for a copy of your data or any other privacy question: <Contact lang="en" />.</li>
      </ul>

      <h2>8. Security</h2>
      <p>
        Data is sent over HTTPS. Passwords and session tokens are stored only as hashes. Facebook tokens are sent to
        Facebook in request headers, never in URLs, and are not stored on our server.
      </p>

      <h2>9. Children</h2>
      <p>The service is for working real estate agents and is not meant for anyone under 18.</p>

      <h2>10. Changes</h2>
      <p>If we change this policy we will update the date at the top and tell signed-in agents in the app.</p>

      <h2>11. Contact</h2>
      <p>Questions or requests: <Contact lang="en" />.</p>
    </LegalShell>
  );
}

function Mongolian() {
  return (
    <LegalShell lang="mn" path="/privacy" title="Нууцлалын бодлого">
      <p>
        Агент Про (цаашид &quot;бид&quot;) нь Монголын үл хөдлөх хөрөнгийн агентуудад зориулсан вэб ажлын орчин юм.
        Агент зар, үйлчлүүлэгч, үзлэгээ нэг дор хөтөлж, өөрийн удирддаг Facebook Page руу зараа нийтэлнэ. Энэ бодлого
        бид ямар мэдээлэл цуглуулж, юунд ашиглаж, хэнтэй хуваалцаж, хэр удаан хадгалж, хэрхэн устгахыг тайлбарлана.
      </p>

      <h2>1. Таны өгөх мэдээлэл</h2>
      <ul>
        <li><b>Бүртгэл:</b> нэр, имэйл, утас, компанийн нэр (заавал биш), нууц үг. Нууц үгийг өөрийг нь биш, зөвхөн scrypt хэшийг хадгална.</li>
        <li><b>Зарууд:</b> таны оруулсан үл хөдлөхийн мэдээлэл (төрөл, үнэ, дүүрэг, хаяг, талбай, өрөө, тайлбар) болон зураг.</li>
        <li><b>Үйлчлүүлэгч, үзлэг:</b> өөрийн үйлчлүүлэгчийн нэр, утас, төсөв, хэрэгцээ, тэмдэглэл, үзлэгийн сэтгэгдэл. Юу оруулахаа та өөрөө шийднэ, түүнийг хадгалах хууль ёсны үндэслэлтэй байх нь таны хариуцлага.</li>
        <li><b>AI хэрэглээ:</b> AI хэрэгсэл ашиглахад огноо, хэрэгсэл, токены тоо, зардлыг бүртгэж, сарын кредитийн үлдэгдлийг харуулна.</li>
      </ul>

      <h2>2. Facebook-ээс авах мэдээлэл</h2>
      <p>Facebook холбох нь заавал биш. «Facebook-ээр нэвтрэх» дарахад дараах эрхүүдийг асууж, зөвхөн доор бичсэнээр ашиглана:</p>
      <table>
        <thead>
          <tr><th>Эрх</th><th>Юу уншиж, юу хийх</th><th>Яагаад</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>pages_show_list</td>
            <td>Таны удирддаг Facebook Page-үүдийн жагсаалт (ID, нэр, ангилал, зураг) болон Page бүрийн токен.</td>
            <td>Зараа аль Page руугаа нийтлэхээ сонгоход.</td>
          </tr>
          <tr>
            <td>pages_manage_posts</td>
            <td>Таны сонгосон Page дээр пост (текст, линк, зураг) үүсгэх, хуваарьт пост хийх, хуваарьт постыг цуцлах.</td>
            <td>«Нийтлэх» дарахад зарыг тань нийтлэхэд. Таны үйлдэлгүйгээр хэзээ ч пост хийхгүй.</td>
          </tr>
          <tr>
            <td>pages_read_engagement</td>
            <td>Page-ийн мэдээлэл, дөнгөж нийтэлсэн постын холбоос, хуваарьт постуудыг унших.</td>
            <td>Page-үүдийг харуулах, шинэ постын холбоос өгөх, хуваарьт постыг харж цуцлахад.</td>
          </tr>
        </tbody>
      </table>
      <p>Мөн аль бүртгэл холбогдсоныг харуулахын тулд таны Facebook ID, нэрийг авна.</p>
      <p>
        <b>Facebook мэдээлэл хаана хадгалагдах вэ:</b> бид таны Facebook токен, ID, Page жагсаалт, постыг манай өгөгдлийн
        санд <b>хадгалдаггүй</b>. Нэвтэрсний дараа токен таны хөтөч рүү нэг удаа дамжиж, зөвхөн тэр төхөөрөмжийн
        хөтчийн localStorage-д хадгалагдана. Пост хийх бүрт хөтөч Page токеныг манай сервер рүү илгээж, сервер түүнийг
        Facebook руу дамжуулаад хадгалдаггүй. «Салгах» дарахад токен хөтчөөс устна.
      </p>
      <p>Facebook-ийн мэдээллийг зар сурталчилгаанд ашиглахгүй, зарахгүй, профайл үүсгэхгүй, Meta-аас өөр хэнтэй ч хуваалцахгүй.</p>

      <h2>3. Автоматаар цуглуулах мэдээлэл</h2>
      <ul>
        <li>Нэвтэрсэн байдлыг 30 хоног хүртэл хадгалах күүки (<code>agent_session</code>). Зөвхөн хэшийг нь хадгална.</li>
        <li>Facebook нэвтрэлтийг хамгаалах богино хугацааны күүки (10 минутын дотор устна).</li>
        <li>Үсгийн хэмжээний сонголт (таны хөтөчид).</li>
        <li>Аюулгүй байдлын үүднээс хостинг үйлчилгээний энгийн лог (IP хаяг, цаг, хуудас).</li>
      </ul>
      <p>Бид зар сурталчилгааны болон аналитикийн мөрдөгч ашигладаггүй.</p>

      <h2>4. Мэдээллийг юунд ашиглах</h2>
      <ul>
        <li>Таны ажлын орчныг ажиллуулах: зар, үйлчлүүлэгч, үзлэг, сануулга.</li>
        <li>Таны хүсэлтээр Facebook Page руу зар нийтлэх.</li>
        <li>Бэлэн, нийтэлсэн, зарагдсан зарын нийтийн хуудсыг (<code>/p/…</code>) таны нэр, утастай харуулах. Ноорог харагдахгүй.</li>
        <li>AI товч дарахад тайлбар бичих, зураг сайжруулах.</li>
        <li>Үйлчилгээг аюулгүй байлгах, тусламжийн хүсэлтэд хариулах.</li>
      </ul>

      <h2>5. Хэнтэй хуваалцах</h2>
      <ul>
        <li><b>Meta Platforms</b>: таны нийтлэх пост, зураг, сонгосон Page руу.</li>
        <li><b>Anthropic</b>: зөвхөн «AI-аар тайлбар бичүүлэх» дарахад тухайн зарын мэдээлэл, 3 хүртэлх зургийг Claude API руу илгээнэ. Anthropic API-ийн өгөгдлөөр загвараа сургадаггүй.</li>
        <li><b>Хостинг үйлчилгээ</b>: бидний өмнөөс өгөгдлийг хадгална.</li>
        <li>Хуулиар шаардсан тохиолдолд эрх бүхий байгууллага.</li>
      </ul>
      <p>Бид хувийн мэдээллийг хэзээ ч зардаггүй.</p>

      <h2>6. Хадгалах хугацаа</h2>
      <p>
        Таны бүртгэл, ажлын өгөгдлийг та устгах хүртэл хадгална. Зар, үйлчлүүлэгч, үзлэгийг устгахад шууд устна.
        Бүртгэлээ устгахад бүх өгөгдөл шууд устах бөгөөд нөөц хуулбар 30 хоногийн дотор дарагдана.
      </p>

      <h2>7. Таны сонголт, эрх</h2>
      <ul>
        <li>Өгөгдлөө апп дотроос хэзээ ч харж, засах (Тохиргоо, Миний зарууд, Үйлчлүүлэгчид).</li>
        <li>Апп дээр Facebook-ээ салгах, Facebook дээр: Settings &amp; privacy → Settings → Business integrations (эсвэл Apps and websites) хэсгээс аппыг хасах.</li>
        <li>Бүртгэл, бүх өгөгдлөө устгах: Тохиргоо → Бүртгэл устгах. <Link href="/data-deletion">Өгөгдөл устгах</Link> хуудсыг үзнэ үү.</li>
        <li>Өгөгдлийнхөө хуулбар авах, бусад асуулт: <Contact lang="mn" />.</li>
      </ul>

      <h2>8. Аюулгүй байдал</h2>
      <p>
        Өгөгдөл HTTPS-ээр дамжина. Нууц үг, нэвтрэлтийн токеныг зөвхөн хэш хэлбэрээр хадгална. Facebook токеныг URL-д биш,
        header-ээр дамжуулж, серверт хадгалдаггүй.
      </p>

      <h2>9. Хүүхэд</h2>
      <p>Үйлчилгээ нь ажиллаж буй агентуудад зориулагдсан, 18-аас доош насныханд зориулаагүй.</p>

      <h2>10. Өөрчлөлт</h2>
      <p>Бодлогыг өөрчилбөл дээрх огноог шинэчилж, нэвтэрсэн агентуудад апп дотор мэдэгдэнэ.</p>

      <h2>11. Холбоо барих</h2>
      <p>Асуулт, хүсэлт: <Contact lang="mn" />.</p>
    </LegalShell>
  );
}
