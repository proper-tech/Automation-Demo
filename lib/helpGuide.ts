// Everything the help robot can say. Client-safe.
// The AI never writes to the user: it only picks ids from this list (lib/help.ts), and the text below is shown
// as it stands. To teach the robot something new, add an entry here.
import type { Role } from "./session";

// The mascot's name. Change it here and it changes everywhere.
export const MASCOT = "Тусгал";

export type HelpTopic = {
  id: string;
  ask: string; // the question, as the user would put it
  text: string;
  steps?: string[];
  link?: { href: string; label: string };
  // "Show me": he walks to this element and points at it. Without href: on whatever page is open.
  show?: { sel: string; say: string; href?: string };
  words: string[]; // beginnings of words, Cyrillic and Latin, used when the AI is not available
  roles?: Role[]; // left out: everyone
  on?: string[]; // suggested while one of these pages is open
};

export const HELP: HelpTopic[] = [
  {
    id: "post", ask: "Зараа яаж нийтлэх вэ?", text: "Зураг, дүүрэг, үнэ гурав байхад л хангалттай.",
    steps: ["Дээд талын «Шинэ зар» товчийг дарна.", "Зургаа нэмээд дүүрэг, өрөө, үнээ сонгоно.", "«Нийтлэх» дарна. Зар «Удахгүй нийтлэгдэнэ» төлөвт орно.", "Facebook-т гармагц төлөв нь «Facebook-т гарсан» болно."],
    link: { href: "/dashboard/listings/new", label: "Зар оруулах" },
    show: { sel: ".top-new", say: "Энд дараад зураг, дүүрэг, үнээ оруулна." },
    words: ["нийтл", "зар оруул", "шинэ зар", "пост хий", "пост оруул", "зар тав", "niitl", "zar oruul", "shine zar", "post hii", "post oruul", "zar tav"],
    on: ["/dashboard", "/dashboard/listings", "/dashboard/facebook"],
  },
  {
    id: "not-posted", ask: "Зар минь яагаад Facebook-т гарахгүй байна вэ?", text: "Эхлээд зарынхаа төлөвийг «Миний зарууд» дээрээс хараарай.",
    steps: ["«Ноорог» бол хараахан нийтлээгүй байна. «Нийтлэх» дарна.", "«Удахгүй нийтлэгдэнэ» бол ээлжээ хүлээж байна. Дахин зар үүсгэх хэрэггүй.", "Удаан хүлээгээд гарахгүй бол админдаа хэлээрэй."],
    link: { href: "/dashboard/listings", label: "Миний зарууд" },
    words: ["гарахгүй", "гарсангүй", "нийтлэгдэхгүй", "нийтлэгдсэнгүй", "удахгүй нийтл", "garahgui", "garsangui", "niitlegdehgui"],
    on: ["/dashboard/facebook"],
  },
  {
    id: "fill", ask: "Зараа бичихгүйгээр ярьж бөглөж болох уу?", text: "Болно. Байрныхаа тухай ярих эсвэл эзний мессежийг хуулж тавихад AI талбаруудыг бөглөнө.",
    steps: ["«Шинэ зар» дарна.", "«Ярьж эсвэл хуулж бөглөх» дарна.", "Ярих эсвэл текстээ тавиад «Талбаруудыг бөглөх» дарна.", "Үнэ, өрөө, дүүрэг зөв эсэхийг шалгана."],
    link: { href: "/dashboard/listings/new", label: "Зар оруулах" },
    show: { sel: ".top-new", say: "Энд дараад «Ярьж эсвэл хуулж бөглөх»-ийг сонгоно." },
    words: ["ярьж", "ярих", "хуулж", "дуугаар", "микрофон", "yarij", "huulj", "duugaar"],
  },
  {
    id: "describe", ask: "Зарын тайлбарыг AI-аар яаж бичүүлэх вэ?", text: "AI таны оруулсан мэдээлэл, зургаас тайлбар бичнэ. Дараа нь та засаж болно.",
    steps: ["Зараа дэлгэрэнгүй маягтаар нээнэ.", "«Тайлбар» алхам дээр «AI-аар тайлбар бичүүлэх» дарна.", "Уншаад, буруу зүйл байвал засна."],
    link: { href: "/dashboard/listings/new", label: "Дэлгэрэнгүй маягт" },
    words: ["тайлбар", "tailbar"],
  },
  {
    id: "photos", ask: "Зургаа яаж сайжруулах, солих вэ?", text: "Эхний зураг нь нүүр зураг болж, Facebook дээр хамгийн түрүүнд харагдана.",
    steps: ["Зараа нээгээд «Зураг» алхам руу орно.", "Нүүр зургаа солих бол «Нүүр болгох» дарна.", "Гэрэлтүүлж тодруулах бол «Сайжруулах» дарна. Энэ үнэгүй.", "Таалагдахгүй бол «Буцаах» дарна."],
    link: { href: "/dashboard/listings", label: "Миний зарууд" },
    words: ["зураг", "зург", "zurag", "zurg"],
  },
  {
    id: "edit", ask: "Зар, үнээ яаж засах вэ?", text: "Засвар апп дотор шууд хадгалагдана. Facebook-т аль хэдийн гарсан пост шинэчлэгдсэн эсэхийг хуудсан дээрээ шалгаарай.",
    steps: ["«Миний зарууд» дээр зарынхаа «Бусад» цэсийг нээнэ.", "«Засах» дарж үнэ, мэдээллээ өөрчилнө.", "«Өөрчлөлтөө хадгалах» дарна."],
    link: { href: "/dashboard/listings", label: "Миний зарууд" },
    show: { sel: ".listing .more-menu summary", say: "Энэ цэсийг нээгээд «Засах» дарна.", href: "/dashboard/listings" },
    words: ["засах", "засвар", "өөрчл", "үнэ бууруул", "үнээ", "zasah", "oorchl", "uurchl"],
    on: ["/dashboard/listings"],
  },
  {
    id: "sold", ask: "Байр зарагдсан бол яах вэ?", text: "Зарагдсан гэж тэмдэглэхэд гэрээ, шимтгэл тань KPI оноонд орно.",
    steps: ["«Миний зарууд» дээр зарынхаа «Бусад» цэсийг нээнэ.", "«Зарагдсан гэж тэмдэглэх» дарна.", "Зарагдсан үнэ, шимтгэлийн хувиа бичээд хадгална.", "Facebook дээрх пост үлдсэн бол хуудаснаасаа устгаарай."],
    link: { href: "/dashboard/listings", label: "Миний зарууд" },
    show: { sel: ".listing .more-menu summary", say: "Энэ цэсэнд «Зарагдсан гэж тэмдэглэх» бий.", href: "/dashboard/listings" },
    words: ["зарагд", "зарчихсан", "зарсан", "түрээслэгд", "шимтгэл", "zaragd", "zarchihsan", "zarsan", "shimtgel"],
    on: ["/dashboard/listings"],
  },
  {
    id: "delete-listing", ask: "Зараа яаж устгах вэ?", text: "Устгасан зарыг буцаах боломжгүй. Зарагдсан бол устгахын оронд «Зарагдсан» гэж тэмдэглээрэй, тэгвэл KPI-д тооцогдоно.",
    steps: ["«Миний зарууд» дээр зарынхаа «Бусад» цэсийг нээнэ.", "«Устгах» дарж баталгаажуулна."],
    link: { href: "/dashboard/listings", label: "Миний зарууд" },
    show: { sel: ".listing .more-menu summary", say: "Энэ цэсний хамгийн доор «Устгах» бий.", href: "/dashboard/listings" },
    words: ["устга", "ustga"],
  },
  {
    id: "groups", ask: "Facebook группт яаж тавих вэ?", text: "Facebook группт автоматаар пост хийхийг зөвшөөрдөггүй. Тиймээс би текст, зургийг бэлдэж, та өөрөө тавина.",
    steps: ["Зар тавьдаг группуудынхаа холбоосыг «Группууд» хуудсанд нэг удаа нэмнэ.", "Зар дээрээ «Группт тавих» дарна.", "Групп нээгдэхэд пост хийгээд буцаж ирнэ.", "«Тавьчихлаа» дарвал дараагийн групп бэлэн болно."],
    link: { href: "/dashboard/groups", label: "Группууд" },
    show: { sel: ".page form input", say: "Группийнхээ холбоосыг энд тавина.", href: "/dashboard/groups" },
    words: ["групп", "групт", "бүлэг", "хуваалц", "grupp", "group", "grupt", "share"],
    on: ["/dashboard/groups", "/dashboard/share", "/dashboard/facebook"],
  },
  {
    id: "link", ask: "Зараа үйлчлүүлэгчид яаж илгээх вэ?", text: "Зар бүр өөрийн хуудастай. Холбоосыг нь Messenger, Viber-аар илгээж болно.",
    steps: ["«Миний зарууд» дээр зарынхаа «Бусад» цэсийг нээнэ.", "«Холбоос хуулах» дарна.", "Үйлчлүүлэгч рүүгээ чатаар илгээнэ."],
    link: { href: "/dashboard/listings", label: "Миний зарууд" },
    show: { sel: ".listing .more-menu summary", say: "Энэ цэсийг нээгээд «Холбоос хуулах» дарна.", href: "/dashboard/listings" },
    words: ["холбоос", "линк", "viber", "вайбер", "holboos", "link"],
  },
  {
    id: "connect", ask: "Facebook хуудсаа яаж холбох вэ?", text: "Хувийн профайл биш, өөрийн удирддаг Facebook хуудсаа (Page) холбоно. Нууц үгээ надад эсвэл апп-д бичих хэрэггүй, Facebook-ийн өөрийнх нь цонхонд нэвтэрнэ.",
    steps: ["«Чатботын тохиргоо» хуудсыг нээнэ.", "«Facebook хуудсаа холбох» дарна.", "Facebook-ийн цонхонд хуудсаа сонгож, бүх эрхийг зөвшөөрнө."],
    link: { href: "/dashboard/bot/settings", label: "Хуудсаа холбох" },
    show: { sel: "a[href^='/api/auth/login?next=bot']", say: "Энд дарж Facebook хуудсаа холбоно.", href: "/dashboard/bot/settings" },
    words: ["холбох", "хуудсаа холб", "page холб", "пэйж", "холбогд", "holboh", "holbogd", "facebook holb"],
    on: ["/dashboard/bot", "/dashboard/bot/settings"],
  },
  {
    id: "bot", ask: "Чатбот яаж ажилладаг вэ?", text: "Чатбот таны Facebook хуудас руу Messenger-ээр бичсэн хүнд өдөр шөнөгүй хариулна. Зөвхөн таны бичсэн мэдээлэл, таны заруудаас хариулна.",
    steps: ["Хүн хуудас руу тань бичнэ.", "Чатбот хариулж, тохирох заруудаас тань илгээнэ.", "Бичсэн хүн «Үйлчлүүлэгчид» хэсэгт өөрөө нэмэгдэнэ.", "Тантай ярихыг хүсвэл чатбот түр зогсож, нүүр хуудсанд тань мэдэгдэнэ."],
    link: { href: "/dashboard/bot", label: "Чатбот" },
    words: ["чатбот", "бот яаж", "бот гэж", "messenger", "мессенжер", "chatbot", "chat bot", "bot yaj"],
    on: ["/dashboard", "/dashboard/bot"],
  },
  {
    id: "bot-setup", ask: "Чатботоо яаж асаах вэ?", text: "Эхлээд Facebook хуудсаа холбосон байх хэрэгтэй.",
    steps: ["«Чатботын тохиргоо» хуудсанд «AI хариулт» хэсгийг нээж асаана.", "Бизнесийн мэдээллээ бичнэ эсвэл файл хавсаргана.", "«Хадгалах» дарна.", "Дээд талын «Чатбот» товчийг асаана."],
    link: { href: "/dashboard/bot/settings", label: "Чатботын тохиргоо" },
    show: { sel: ".bot-page .switch, .bot-page a.fb-btn", say: "Хуудсаа холбоод, эндээс асаана.", href: "/dashboard/bot/settings" },
    words: ["чатбот", "chatbot", "асаах", "асаая", "тохируул", "унтраа", "asaah", "tohiruul", "untraa"],
    on: ["/dashboard/bot", "/dashboard/bot/settings"],
  },
  {
    id: "bot-knowledge", ask: "Чатботод ямар мэдээлэл өгөх вэ?", text: "Үйлчлүүлэгчид тань байнга асуудаг зүйлийг бичнэ: танилцуулга, хаяг, утас, ажиллах цаг, үйлчилгээний хөлс. Нууц, дотоод мэдээлэл бүү бичээрэй: чатбот үүнийг хүнд хэлж болно.",
    steps: ["«AI хариулт» хэсэгт «Бизнесийн мэдээлэл»-ээ бичнэ. «Бэлэн загвар оруулах» товч бий.", "PDF, Word, Excel файл эсвэл Google Docs холбоос нэмж болно.", "«Туршиж үзэх» хэсэгт үйлчлүүлэгч шиг асууж шалгана. Facebook руу юу ч явахгүй."],
    link: { href: "/dashboard/bot/settings", label: "Чатботын тохиргоо" },
    words: ["мэдээлэл өг", "мэдлэг", "буруу хариул", "файл", "турши", "medeelel", "buruu hariul", "turshi"],
    on: ["/dashboard/bot/settings"],
  },
  {
    id: "bot-takeover", ask: "Чатботын оронд өөрөө яаж хариулах вэ?", text: "Та хүссэн үедээ ярианд орж болно.",
    steps: ["«Чатбот» хуудсанд тухайн хүнийг сонгоно.", "«Би өөрөө хариулъя» дарна. Чатбот тэр хүнд хариулахаа түр зогсооно.", "«Messenger дээр нээх» дарж хариулна.", "Дуусаад «Ботыг буцааж асаах» дарна."],
    link: { href: "/dashboard/bot", label: "Чатбот" },
    words: ["өөрөө хариул", "би хариул", "зогсоо", "ooroo hariul", "uuruu hariul", "zogsoo"],
    on: ["/dashboard/bot"],
  },
  {
    id: "comments", ask: "Сэтгэгдэлд автоматаар хариулж болох уу?", text: "Болно. Пост дээр тань сэтгэгдэл бичсэн хүнд чатаар мэдээлэл илгээж, доор нь хариу бичнэ.",
    steps: ["Чатботын тохиргоонд «Сэтгэгдэлд хариулах» хэсгийг асаана.", "Ямар үг орсон сэтгэгдэлд хариулахаа бичнэ. Хоосон бол бүгдэд нь хариулна.", "Илгээх мессежээ бичээд хадгална."],
    link: { href: "/dashboard/bot/settings", label: "Чатботын тохиргоо" },
    words: ["сэтгэгд", "коммент", "comment", "setgegd", "komment"],
    on: ["/dashboard/bot/settings"],
  },
  {
    id: "clients", ask: "Үйлчлүүлэгчээ яаж бүртгэх вэ?", text: "Чатботоор асуусан хүн өөрөө нэмэгдэнэ. Залгасан хүнээ та гараар нэмнэ.",
    steps: ["«Үйлчлүүлэгчид» хуудсанд «Үйлчлүүлэгч нэмэх» дарна.", "Нэр, утас, юу хайж байгааг нь бичнэ.", "Эргэж залгах өдрөө тавибал нүүр хуудсанд сануулна.", "Үйлчлүүлэгч дээр дарвал тохирох байрууд харагдана."],
    link: { href: "/dashboard/clients", label: "Үйлчлүүлэгчид" },
    show: { sel: ".page-head .btn.primary", say: "Шинэ хүнээ эндээс нэмнэ.", href: "/dashboard/clients" },
    words: ["үйлчлүүлэгч", "эргэж залга", "утас бүртг", "uilchluulegch", "vilchlvvlegch", "client", "ergej zalga"],
    on: ["/dashboard/clients"],
  },
  {
    id: "viewings", ask: "Үзлэг яаж товлох вэ?", text: "Товлосон үзлэг нүүр хуудсанд тань сануулга болж гарна.",
    steps: ["«Үзлэгүүд» хуудсанд «Үзлэг товлох» дарна.", "Байр, үйлчлүүлэгч, цагаа сонгоно.", "Үзлэгийн дараа «Болсон» дарж сэтгэгдлийг нь тэмдэглэнэ."],
    link: { href: "/dashboard/viewings", label: "Үзлэгүүд" },
    show: { sel: ".page-head .btn.primary", say: "Үзлэгээ эндээс товлоно.", href: "/dashboard/viewings" },
    words: ["үзлэг", "товло", "байр үзүүл", "uzleg", "vzleg", "tovlo"],
    on: ["/dashboard/viewings", "/dashboard/clients"],
  },
  {
    id: "kpi", ask: "KPI оноо яаж бодогддог вэ?", text: "Сарын оноо 100 хүртэл. Шимтгэл 35, үзлэг 20, гэрээ 15, шинэ зар 15, групп пост 15 оноотой. Зорилтдоо хүрвэл тухайн хэсгийн оноог бүтэн авна.",
    steps: ["KPI хуудсанд хэсэг бүр дээр дарж дэлгэрэнгүйг харна.", "«Зорилтоо өөрчлөх» дарж өөрийн зорилтоо тавина."],
    link: { href: "/dashboard/kpi", label: "KPI" },
    show: { sel: ".kpi-foot .pill", say: "Зорилтоо эндээс тавина.", href: "/dashboard/kpi" },
    words: ["kpi", "кпи", "оноо", "зорилт", "статистик", "onoo", "zorilt", "statistik"],
    on: ["/dashboard/kpi", "/dashboard/stats"],
  },
  {
    id: "progress", ask: "Миний зарын үнэ зах зээлд таарч байна уу?", text: "«Зарын явц» хуудас зар бүрийн үнийг дүүргийн дундаж, ойролцоох зартай харьцуулж, юуг сайжруулахыг зөвлөнө. Би өөрөө үнэ тогтоож өгөхгүй.",
    link: { href: "/dashboard/progress", label: "Зарын явц" },
    words: ["зах зээл", "харьцуул", "дундаж", "зарын явц", "м2", "м²", "zah zeel", "haritsuul", "dundaj"],
    on: ["/dashboard/progress"],
  },
  {
    id: "credits", ask: "Кредит гэж юу вэ?", text: "AI тайлбар бичих, чатбот хариулах бүрд сарын кредитээс хасагдана. Кредит сар бүр шинэчлэгдэнэ. Надаас асуухад кредит хасагдахгүй. Өөрийн AI түлхүүрээ холбосон бол кредит хасагдахгүй, төлбөрийг тэр үйлчилгээнд шууд төлнө.",
    link: { href: "/dashboard/bot/settings", label: "AI сонголт" },
    words: ["кредит", "түлхүүр", "gemini", "chatgpt", "claude", "kredit", "credit", "api key"],
  },
  {
    id: "profile", ask: "Нэр, утас, нууц үгээ яаж солих вэ?", text: "Нэр, утас тань Facebook пост болон зарын хуудсан дээр харагдана. Нууц үгээ хэнд ч, надад ч бүү бичээрэй.",
    steps: ["Баруун дээд булангийн дугуй товчийг дараад «Тохиргоо» руу орно.", "Профайлаа засаад «Хадгалах» дарна.", "Нууц үгээ доорх «Нууц үг солих» хэсгээс солино."],
    link: { href: "/dashboard/settings", label: "Тохиргоо" },
    show: { sel: ".page form .btn.primary", say: "Нэр, утсаа засаад энд хадгална.", href: "/dashboard/settings" },
    words: ["нууц үг", "профайл", "утсаа", "нэрээ", "пароль", "nuuts ug", "profail", "password", "utsaa"],
    on: ["/dashboard/settings"],
  },
  {
    id: "delete-account", ask: "Бүртгэлээ яаж устгах вэ?", text: "Бүртгэл, зар, үйлчлүүлэгч, чатботын яриа бүрмөсөн устана. Буцаах боломжгүй. Facebook дээр гарсан постууд тэндээ үлдэнэ.",
    steps: ["«Тохиргоо» хуудасны доод хэсэгт «Бүртгэлээ устгах»-ыг олно.", "Нууц үгээ бичиж баталгаажуулна."],
    link: { href: "/dashboard/settings", label: "Тохиргоо" },
    words: ["бүртгэлээ устга", "бүртгэл устга", "burtgel ustga", "burtgelee ustga"],
  },
  {
    id: "samples", ask: "Жишээ өгөгдлөөр туршиж болох уу?", text: "Болно. Жишээ зар, үйлчлүүлэгчид Facebook-т гарахгүй, таны өөрийн бүртгэлд хүрэхгүй.",
    steps: ["«Тохиргоо» хуудсанд «Жишээ өгөгдөл оруулах» дарна.", "Дуусаад «Жишээг арилгах» дарна."],
    link: { href: "/dashboard/settings", label: "Тохиргоо" },
    words: ["жишээ", "jishee"],
    on: ["/dashboard/settings"],
  },
  {
    id: "theme", ask: "Бараан, цайвар өнгийг яаж солих вэ?", text: "Баруун дээд булангийн дугуй товчийг дарахад гарах цэснээс өнгөө солино.",
    show: { sel: ".me-button", say: "Энэ товчийг дарж өнгөө солино." },
    words: ["бараан", "цайвар", "харанхуй", "dark", "baraan", "tsaivar"],
  },
  {
    id: "branch", ask: "Салбарынхаа үр дүнг хаанаас харах вэ?", text: "«Салбар» хуудсанд салбарын агентуудын үр дүн харагдана. Үйлчлүүлэгчийн нэр, утас харагдахгүй, зөвхөн тоо нь гарна.",
    link: { href: "/dashboard/branch", label: "Салбар" }, roles: ["broker", "admin"],
    words: ["салбар", "salbar"], on: ["/dashboard/branch"],
  },
  {
    id: "invite", ask: "Шинэ агент яаж урих вэ?", text: "Урилгын холбоосыг нэг удаа ашиглана.",
    steps: ["«Агентууд» хуудсанд агентын имэйлийг бичээд «Урилга үүсгэх» дарна.", "Гарсан холбоосыг Messenger эсвэл Viber-аар илгээнэ.", "Бүртгүүлсний дараа салбар, эрхийг нь сонгоно."],
    link: { href: "/dashboard/agents", label: "Агентууд" }, roles: ["admin"],
    show: { sel: ".page form .btn.primary", say: "Имэйлийг нь бичээд энд дарна.", href: "/dashboard/agents" },
    words: ["агент ури", "агент нэм", "урилга", "agent uri", "agent nem", "urilga"], on: ["/dashboard/agents", "/dashboard/system"],
  },
  {
    id: "reset", ask: "Агент нууц үгээ мартсан бол яах вэ?", text: "Холбоос илгээхийн өмнө бүртгэлтэй утас руу нь залгаж, өөрөө мөн эсэхийг заавал шалгаарай.",
    steps: ["«Агентууд» хуудсанд тухайн хүний «Нууц үг сэргээх» дарна.", "Гарсан холбоосыг өөрт нь илгээнэ. Нэг удаа ашиглана."],
    link: { href: "/dashboard/agents", label: "Агентууд" }, roles: ["admin"],
    words: ["мартсан", "сэргээ", "martsan", "sergee"], on: ["/dashboard/agents"],
  },
  {
    id: "about", ask: `${MASCOT} гэж хэн бэ?`, text: `Намайг ${MASCOT} гэдэг. Би Агент Про-г яаж ашиглахыг зааж өгдөг туслах робот. Таны зар, үйлчлүүлэгч, чатыг би харж чадахгүй, таны өмнөөс юу ч нийтлэхгүй, өөрчлөхгүй. Намайг чирээд хаана ч тавьж болно.`,
    words: ["чи хэн", "та хэн", "хэн бэ", "нэр чинь", "сайн уу", "сайн байна уу", "hello", "chi hen", "ta hen", "sain uu", "sain baina uu", "sn bnu", MASCOT.toLowerCase(), "tusgal"],
  },
];

export const topicsFor = (role: Role) => HELP.filter((t) => !t.roles || t.roles.includes(role));

// Up to four questions that fit the open page, without the ones already answered.
export function suggestions(role: Role, path: string, asked: string[]) {
  const all = topicsFor(role).filter((t) => !asked.includes(t.id));
  const here = all.filter((t) => t.on?.includes(path));
  const start = all.filter((t) => ["post", "bot", "groups", "clients"].includes(t.id));
  return [...new Set([...here, ...start])].slice(0, 4);
}
