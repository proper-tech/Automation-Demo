# FB Page Poster

Facebook **Page** руу текст, зураг, линктэй пост болон хуваарьт пост хийх Next.js апп.

> ⚠️ Facebook **групп** руу API-аар пост хийх боломжийг Meta 2024 оны 4-р сарын 22-нд хассан. Энэ апп зөвхөн **Page** дээр ажиллана.

## Боломжууд
- User Access Token оруулаад өөрийн удирддаг бүх Page-ийг татах
- Нэг эсвэл хэд хэдэн Page сонгоод нэг дор пост хийх
- Текст, линк, 10 хүртэл зураг (чирж оруулах боломжтой)
- Хуваарьт пост: 10 минутаас 30 хоногийн хооронд
- Хуваарьт постуудын жагсаалт харах, устгах
- Богино токеныг урт хугацааны (~60 хоног) токен болгох (заавал биш)

## Ажиллуулах

```bash
npm install
cp .env.example .env.local   # заавал биш
npm run dev
```
Дараа нь http://localhost:3000 нээнэ.

## Токен авах (зөвлөмж: "Facebook-ээр нэвтрэх" товч)

Нэг удаа тохируулсны дараа токенуудыг апп өөрөө авна. Тохиргооны алхмууд апп-ын эхний хэсэгт мөн харагдана.

1. https://developers.facebook.com/apps → **Create App**.
2. Апп дээрээ **Facebook Login** нэмээд, **Settings → Valid OAuth Redirect URIs** талбарт
   `http://localhost:3000/api/auth/callback` оруулна (localhost нь Development горимд автоматаар зөвшөөрөгддөг).
3. **App settings → Basic**-ээс App ID, App Secret-ээ авч `.env.local` файлд бичнэ:
   ```
   FB_APP_ID=...
   FB_APP_SECRET=...
   ```
4. `npm run dev`-ээ дахин асаагаад **Facebook-ээр нэвтрэх** дарна. Апп код → user токен → урт хугацааны токен → Page токенуудыг автоматаар авна.

"Facebook Login for Business" ашиглаж байвал Configuration үүсгээд ID-г нь `FB_LOGIN_CONFIG_ID`-д бичнэ.

## Токеноо гараар оруулах (хувилбар)

1. https://developers.facebook.com → **My Apps → Create App**.
2. **Tools → Graph API Explorer** нээнэ.
3. Апп-аа сонгоод **User Token** гэж сонгоно.
4. Дараах эрхүүдийг нэмнэ:
   - `pages_show_list`
   - `pages_manage_posts`
   - `pages_read_engagement`
5. **Generate Access Token** дарж зөвшөөрөөд токеныг хуулна.
6. Апп дээр токеноо оруулаад **Хуудсаа татах** дарна.

### Токены хугацаа
- Graph API Explorer-ийн токен ~1–2 цагийн дараа дуусна.
- `.env.local` дотор `FB_APP_ID`, `FB_APP_SECRET`-ээ бичвэл апп дээрх **Урт хугацааны болгох** товч ажиллаж, ~60 хоногийн токен авна.
- Урт хугацааны user токеноор татсан **Page токен хугацаа дуусахгүй**.

### Анхаарах
- Апп чинь **Development** горимд байхад зөвхөн апп-ын admin/developer/tester хүмүүс өөрийн Page-ууд дээрээ ашиглах боломжтой. Энэ нь хувийн хэрэгцээнд хангалттай.
- Бусад хүмүүст ашиглуулах бол Meta-гийн **App Review**-д `pages_manage_posts` эрхээ батлуулах шаардлагатай.

## Бүтэц
```
app/
  page.tsx                  # UI (client component)
  api/pages/route.ts        # /me/accounts → Page жагсаалт + Page токен
  api/post/route.ts         # зураг upload → /{page}/feed (шууд эсвэл хуваарьт)
  api/scheduled/route.ts    # хуваарьт постууд: жагсаалт / устгах
  api/token/exchange/route.ts  # урт хугацааны токен
lib/graph.ts                # Graph API helper-ууд
```

## Аюулгүй байдал
- Токенууд серверт хадгалагдахгүй. "Энэ төхөөрөмж дээр хадгалах"-ыг чагталбал зөвхөн хөтчийн localStorage-д хадгалагдана.
- Graph API руу токеныг URL-д биш, `Authorization` header-ээр дамжуулдаг.
- Нийтэд байршуулах (Vercel г.м.) бол нэвтрэх хамгаалалт нэмэхийг зөвлөж байна.
# Automation-Demo
