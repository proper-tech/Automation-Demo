import type { Metadata } from "next";
import Link from "next/link";
import { LegalContact } from "../components/LegalContact";
import { legalInfo, POLICY_UPDATED } from "@/lib/legal";
import { ThemeToggle } from "../components/ThemeToggle";

// Public: Meta's reviewers and crawler open this without logging in.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Privacy Policy · Нууцлалын бодлого · Агент Про",
  description: "What data Agent Pro collects, why, who receives it, and how to have it deleted.",
};

export default function PrivacyPage() {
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
          <h1>Нууцлалын бодлого</h1>
          <p className="muted">Шинэчилсэн: {POLICY_UPDATED}</p>
          <p>
            Агент Про нь үл хөдлөх хөрөнгийн агент болон бизнесүүдэд зар, үйлчлүүлэгчээ бүртгэх, Facebook хуудсандаа
            пост хийх, Messenger болон сэтгэгдэлд автоматаар хариулах боломж олгодог.
            {name && <> Үйлчилгээг <strong>{name}</strong> эрхэлдэг.</>} Энэ бодлого нь ямар мэдээлэл авдаг, юунд
            ашигладаг, хэрхэн устгуулахыг тайлбарлана.
          </p>

          <h2>1. Ямар мэдээлэл авдаг вэ</h2>
          <h3>Бүртгэлтэй хэрэглэгч (агент)</h3>
          <ul>
            <li>Нэр, имэйл, утас, компанийн нэр. Нууц үгийг зөвхөн хэш хэлбэрээр хадгална.</li>
            <li>Таны оруулсан зар, зураг, үйлчлүүлэгчийн мэдээлэл, үзлэгийн товлол, группийн холбоос.</li>
            <li>AI ашигласан тоо, огноо.</li>
            <li>Чатботод хавсаргасан файл, Google Docs-ийн текст. Эх файлыг хадгалахгүй, зөвхөн текстийг нь хадгална.</li>
            <li>Та өөрийн AI үйлчилгээний API түлхүүр оруулбал шифрлэж хадгална, зөвхөн сүүлийн 4 тэмдэгтийг харуулна.</li>
          </ul>
          <h3>Facebook-ээс (та хуудсаа холбосон үед)</h3>
          <ul>
            <li>Таны Facebook нэр болон өгсөн эрхийн жагсаалт. Дэлгэцэд харуулна, серверт хадгалахгүй.</li>
            <li>Таны холбосон хуудсуудын нэр, ID, зураг, хандалтын токен. Токеныг серверт шифрлэж хадгална.</li>
            <li>
              «Гараар пост» хуудас нь Facebook токеныг таны хөтөч дээр хадгалдаг. Тэнд «Салгах» дарахад хөтчөөс устана.
            </li>
            <li>
              Таны хуудасны сүүлийн постууд ба сэтгэгдэл. Та хүссэн үед Facebook-ээс шууд уншиж харуулна, хадгалахгүй.
            </li>
          </ul>
          <h3>Холбогдсон хуудас руу бичсэн хүн</h3>
          <ul>
            <li>
              Messenger-ээр бичсэн мессежийн текст ба тухайн хуудсанд хамаарах хэрэглэгчийн ID. Чатбот хариулсан
              яриаг хадгална. Чатботоос асуулт асуусан хүний Facebook нэр, бичсэн мессеж, мессежид бичсэн утасны дугаарыг
              тухайн хуудасны агентын үйлчлүүлэгчийн бүртгэлд автоматаар хадгална.
            </li>
            <li>Постын доорх сэтгэгдлийн текст ба ID. Түлхүүр үг шалгахад ашиглана, текстийг хадгалахгүй.</li>
          </ul>
          <h3>Автоматаар</h3>
          <ul>
            <li>Нэвтрэлтийг хадгалах шаардлагатай cookie. Зар сурталчилгааны cookie ашигладаггүй.</li>
            <li>Нийтэд харагдах зарын хуудсыг өдөрт хэдэн удаа нээснийг тоолно. Хэн нээснийг бүртгэхгүй.</li>
            <li>Байршуулалтын үйлчилгээ IP хаяг, хүсэлтийн цаг зэрэг техникийн бүртгэл хөтөлж болно.</li>
          </ul>

          <h2>2. Юунд ашигладаг вэ</h2>
          <ul>
            <li>Таны сонгосон хуудсанд таны бичсэн постыг нийтлэх, товлох, устгах.</li>
            <li>Та зар дээрээ «Нийтлэх» дарахад манай автомат систем (n8n) зарыг нийтэлж, зарагдсан зарын постыг устгах.</li>
            <li>Хуудас руу тань ирсэн мессеж, сэтгэгдэлд таны тохируулсан хариуг илгээх.</li>
            <li>Зар, үйлчлүүлэгч, үзлэгийн бүртгэлийг тань харуулах.</li>
            <li>Үйлчилгээний алдааг засах, аюулгүй байдлыг хангах.</li>
          </ul>
          <p>Бид хувийн мэдээллийг зардаггүй, зар сурталчилгаанд ашигладаггүй.</p>

          <h2>3. Хэнд дамжуулдаг вэ</h2>
          <ul>
            <li><strong>Meta (Facebook, Messenger):</strong> пост нийтлэх, хариу илгээх.</li>
            <li>
              <strong>Google (Gemini), OpenAI (ChatGPT) эсвэл Anthropic (Claude):</strong> AI чатбот асаалттай үед агентын сонгосон нэг үйлчилгээ рүү хэрэглэгчийн мессеж, сүүлийн
              24 цагийн хэдэн мессеж, агентын бичсэн мэдээллийг хариулт бэлдүүлэхээр илгээнэ. Хүний нэр, Facebook ID-г
              илгээхгүй. AI-аар зарын тайлбар бичүүлэх, үнийн харьцуулалтыг тайлбарлуулахад мөн тэр үйлчилгээ рүү зарын
              мэдээлэл, зургийг илгээнэ. Апп-ын туслах роботоос асуувал зөвхөн бичсэн асуултыг тань, утас, имэйлийг нь
              хасаж, апп-ын ашигладаг AI үйлчилгээ (Google эсвэл Anthropic) рүү илгээнэ.
            </li>
            <li><strong>Vercel, Neon:</strong> апп-ыг байршуулах, өгөгдлийн санг хадгалах.</li>
            <li><strong>OpenFreeMap:</strong> «Зарын явц» хуудсанд газрын зураг харуулах. Хөтөч тань зургийг шууд татдаг тул IP хаяг, харж буй газрын хэсэг дамжина.</li>
            <li>Хууль ёсны шаардлагаар эрх бүхий байгууллагад.</li>
          </ul>
          <p>
            Эдгээр үйлчилгээний сервер Монгол Улсаас гадна байрлаж болно. Таны нийтэлсэн зар, түүн дээрх нэр, утас нийтэд
            харагдана.
          </p>

          <h2>4. Хэр удаан хадгалдаг вэ</h2>
          <ul>
            <li>Чатботын яриа: 30 хоног, дараа нь автомат цэвэрлэгээгээр устана.</li>
            <li>Давхардлаас сэргийлэх мессеж, сэтгэгдлийн ID: 7 хоног, дараа нь мөн адил устана.</li>
            <li>Facebook хуудасны токен, тохиргоо, хавсаргасан файлын текст: та хуудсаа салгах хүртэл.</li>
            <li>Өөрийн AI түлхүүр: та устгах эсвэл бүртгэлээ хаах хүртэл.</li>
            <li>Бүртгэл, зар, үйлчлүүлэгчийн мэдээлэл: та устгах эсвэл бүртгэлээ хаах хүртэл.</li>
          </ul>

          <h2>5. Хамгаалалт</h2>
          <p>
            Холболтыг HTTPS-ээр хамгаална. Facebook хуудасны токен болон AI түлхүүрүүдийг серверт AES-256-GCM-ээр шифрлэнэ. Агент бүр
            зөвхөн өөрийн холбосон хуудас, өөрийн мэдээлэлд хандана. Агент салбарт харьяалагддаг бол тухайн салбарын брокер түүний
            нийтлэгдэх зар, ажлын үр дүнгийн тоог (гэрээ, шимтгэл, үзлэг, шинэ үйлчлүүлэгчийн тоо) харна. Үйлчлүүлэгчийн нэр, утас, яриа
            брокерт харагдахгүй.
          </p>

          <h2>6. Мэдээллээ устгуулах</h2>
          <p>
            Агент <strong>Тохиргоо → Бүртгэлээ устгах</strong> хэсгээс өөрөө устгана. Хуудас руу бичсэн хүн бидэнд имэйл
            бичнэ. Алхам алхмаар: <Link href="/data-deletion">Мэдээлэл устгуулах заавар</Link>. Та мөн мэдээллээ
            харах, засуулах хүсэлт гаргаж болно.
          </p>

          <h2>7. Өөрчлөлт, холбоо барих</h2>
          <p>Бодлого өөрчлөгдвөл энэ хуудсанд нийтэлж, дээрх огноог шинэчилнэ. Асуулт, хүсэлтээ илгээх хаяг:</p>
          <LegalContact name={name} email={email} lang="mn" />
        </section>

        <hr />

        <section id="en" lang="en">
          <h1>Privacy Policy</h1>
          <p className="muted">Last updated: {POLICY_UPDATED}</p>
          <p>
            Agent Pro (Агент Про) lets real estate agents and other businesses manage listings and clients, publish posts
            to their own Facebook Pages, and answer Messenger messages and comments automatically.
            {name && <> The service is operated by <strong>{name}</strong>.</>} This policy explains what data we
            collect, why we use it, and how to have it deleted.
          </p>

          <h2>1. Data we collect</h2>
          <h3>From registered users (agents)</h3>
          <ul>
            <li>Name, email, phone number and company name. Passwords are stored only as a hash.</li>
            <li>Listings, photos, client records, viewing appointments and group links that you enter.</li>
            <li>How often and when you used AI features.</li>
            <li>The text of files and Google documents you attach to the chatbot. We keep the text, not the original file.</li>
            <li>If you add your own AI service API key, we store it encrypted and only ever show its last 4 characters.</li>
          </ul>
          <h3>From Facebook, when you connect a Page</h3>
          <ul>
            <li>Your Facebook name and the permissions you granted. Shown on screen, not stored on our server.</li>
            <li>The name, ID, picture and access token of each Page you connect. Tokens are encrypted on our server.</li>
            <li>
              The manual posting screen keeps your Facebook token in your own browser. Pressing “Салгах” (Disconnect)
              there removes it from the browser.
            </li>
            <li>
              Your Page’s recent posts and their comments. We read them from Facebook when you ask to see them, and do
              not store them.
            </li>
          </ul>
          <h3>From people who write to a connected Page</h3>
          <ul>
            <li>
              The text of Messenger messages and a Page-scoped user ID. We store conversations that the AI answered.
              When a person asks the chatbot something, their Facebook name, their messages, any phone number they
              write and the kind of property they are looking for are saved automatically in the client records of the agent who runs the Page.
            </li>
            <li>The text and ID of comments on posts. We check the text for keywords and do not store it.</li>
          </ul>
          <h3>Automatically</h3>
          <ul>
            <li>A cookie needed to keep you logged in. We do not use advertising cookies.</li>
            <li>We count how many times a public listing page is opened each day. We do not record who opened it.</li>
            <li>Our hosting provider may keep technical logs such as IP address and request time.</li>
          </ul>

          <h2>2. How we use it</h2>
          <ul>
            <li>To publish, schedule and delete the posts you write, on the Pages you choose.</li>
            <li>
              When you press “Нийтлэх” (Publish) on a listing, our automation service (n8n) publishes it, and deletes the
              post once the property is sold.
            </li>
            <li>To send the replies you set up to messages and comments your Page receives.</li>
            <li>To show you your listings, clients and appointments.</li>
            <li>To fix problems and keep the service secure.</li>
          </ul>
          <p>We do not sell personal data or use it for advertising.</p>

          <h2>3. Who receives it</h2>
          <ul>
            <li><strong>Meta (Facebook, Messenger):</strong> to publish posts and deliver replies.</li>
            <li>
              <strong>Google (Gemini), OpenAI (ChatGPT) or Anthropic (Claude):</strong> when an agent turns on the AI chatbot, we send the one
              service the agent chose the
              person’s message, a few messages from the last 24 hours and the agent’s own business information to
              prepare a reply. We do not send the person’s name or Facebook ID. When an agent asks AI to write a listing
              description or explain a price comparison, we send that same service the listing details and photos. When an
              agent asks AI to fill in a listing, we send the text the agent spoke or pasted. When an agent asks AI to word a
              message to a client, we send the listing and what the client is looking for, without the client’s name, phone
              number or notes. When an agent asks the app’s help robot a question, we send only that question, with phone
              numbers and email addresses removed, to the AI service the app uses (Google or Anthropic).
            </li>
            <li><strong>Vercel and Neon:</strong> to host the app and its database.</li>
            <li><strong>OpenFreeMap:</strong> to show the map on the agent’s listing progress page. The browser loads it directly, so the IP address and the area viewed reach that service.</li>
            <li>Authorities, where the law requires it.</li>
          </ul>
          <p>
            These providers may keep servers outside Mongolia. Listings you publish are public, including the name and
            phone number shown on them.
          </p>

          <h2>4. How long we keep it</h2>
          <ul>
            <li>Chatbot conversations: 30 days, then removed by automatic cleanup.</li>
            <li>Message and comment IDs used to avoid duplicate replies: 7 days, then removed the same way.</li>
            <li>Facebook Page tokens, settings and attached document text: until you disconnect the Page.</li>
            <li>Your own AI key: until you remove it or close your account.</li>
            <li>Account, listings and client records: until you delete them or close your account.</li>
          </ul>

          <h2>5. Security</h2>
          <p>
            Connections use HTTPS. Facebook Page tokens and AI keys on our server are encrypted with AES-256-GCM. Each agent can reach
            only the Pages they connected and their own records. If an agent belongs to a branch, that branch’s broker can see the
            agent’s active listings and result totals (deals, commission, viewings, number of new clients). Brokers cannot see client
            names, phone numbers or conversations.
          </p>

          <h2>6. Deleting your data</h2>
          <p>
            Agents can delete their account in <strong>Тохиргоо → Бүртгэлээ устгах</strong> (Settings → Delete
            account). People who wrote to a Page can email us. Step by step:{" "}
            <Link href="/data-deletion#en">data deletion instructions</Link>. You can also ask to see or correct your
            data.
          </p>

          <h2>7. Changes and contact</h2>
          <p>We publish changes on this page and update the date above. Send questions and requests to:</p>
          <LegalContact name={name} email={email} lang="en" />
        </section>
      </article>
    </main>
  );
}
