# Messenger цэсийн бот тохируулах заавар

Facebook Page-ийн Messenger дээр хэрэглэгч товч дараад бэлэн хариу авдаг бот. n8n болон Meta-гийн албан ёсны Messenger Platform ашиглана. AI ашиглахгүй, хариултууд нь таны бичсэн текст.

Сүүлд шинэчилсэн: 2026-12-20

> Энэ заавар Meta болон n8n-ийн баримт бичигт тулгуурласан. Цэсний нэр, байрлал үе үе өөрчлөгддөг тул таарахгүй бол ижил утгатай цэсийг хайгаарай.

## Агуулга

1. [Ажиллах зарчим](#1-ажиллах-зарчим)
2. [Бэлтгэл](#2-бэлтгэл)
3. [Meta: мессежийн мэдэгдэл асаах](#3-meta-мессежийн-мэдэгдэл-асаах)
4. [n8n: мэдэгдлийг салаалах](#4-n8n-мэдэгдлийг-салаалах)
5. [n8n: мессежийн гинж](#5-n8n-мессежийн-гинж)
6. [Get Started товч, байнгын цэс](#6-get-started-товч-байнгын-цэс)
7. [Турших](#7-турших)
8. [Цэсээ өөрчлөх](#8-цэсээ-өөрчлөх)
9. [Түгээмэл алдаа](#9-түгээмэл-алдаа)
10. [Эх сурвалж, холбоосууд](#10-эх-сурвалж-холбоосууд)

---

## 1. Ажиллах зарчим

1. Хэрэглэгч Messenger дээр товч дарна, эсвэл мэндчилнэ.
2. Facebook энэ тухай n8n-ийн webhook хаяг руу мэдэгдэл явуулна.
3. n8n аль товч дарагдсаныг (`payload`) ялгана.
4. n8n тэр товчинд харгалзах бэлэн хариуг сонгоно.
5. n8n хариуг товчнуудын хамт Messenger-ээр буцааж илгээнэ.

Workflow-ийн бүтэц:

```
Comment (POST webhook)
  └─ Is message
       ├─ true  → Msg → Should answer ─ true → Answer → Send reply
       └─ false → Extract → ... (сэтгэгдлийн автомат хариултын хуучин гинж)
```

Жишээнд дөрвөн товч ашигласан. Нэр, хариултыг өөрийнхөөр солино.

| Товчны нэр | payload |
| --- | --- |
| Үнэ | `PRICE` |
| Хүргэлт | `DELIVERY` |
| Байршил | `LOCATION` |
| Оператор | `OPERATOR` |

## 2. Бэлтгэл

Эхлэхээс өмнө дараах зүйлс бэлэн байх ёстой.

- Meta апп, `pages_messaging` эрхтэй. ([Апп-ууд](https://developers.facebook.com/apps/))
- n8n workflow, Meta-д бүртгэгдсэн webhook хаягтай (`/webhook/fb-comments`), Active төлөвтэй.
- n8n дээр `Authorization: Bearer <Page токен>` агуулсан Header Auth credential.
- **Хугацаа дуусахгүй Page токен.** Доорх аргаар авна.
- Page ID (тоо).

### Хугацаа дуусахгүй Page токен авах

Graph API Explorer-ийн "User or Page" жагсаалтаас шууд Page сонгож авдаг токен хэдхэн цагийн дараа дуусдаг. n8n-д заавал доорх аргаар авсан токеныг ашиглана.

1. [Graph API Explorer](https://developers.facebook.com/tools/explorer/) дээр **User Token** сонгоод **Generate Access Token** дарна. Эрхүүд: `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`, `pages_read_user_content`, `pages_manage_engagement`, `pages_messaging`.
2. Токеныг [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/) дээр буулгаж **Debug** дарна.
3. Доод талын **Extend Access Token** дарж урт хугацааны user токен авна. Энэ алхмыг алгасаж болохгүй.
4. Explorer руу буцаж, Access Token талбарт урт user токеноо буулгана.
5. `me/accounts?fields=id,name,access_token` гэж **Submit** хийнэ.
6. Хариунаас Page-ийнхээ `id` (Page ID) болон `access_token` (Page токен)-ийг авна.
7. Page токеноо Debugger дээр шалгана. **Expires: Never** гэж гарах ёстой.
8. n8n → **Credentials** → Header Auth → **Value**: `Bearer ` + Page токен, **Save**.

> **Аюулгүй байдал.** Page токен нь Page-ийн нэрээр пост хийх, мессеж илгээх эрхтэй. Чат, имэйл, дэлгэцийн зураг, git-д хэзээ ч бүү оруул. Ил гарсан бол Graph API Explorer дээр тэр токеноор `DELETE me/permissions` явуулж цуцлаад, шинээр авна.

## 3. Meta: мессежийн мэдэгдэл асаах

1. Meta dashboard → **Webhooks** → зүүн жагсаалтаас **Page**.
2. Талбаруудаас **messages** болон **messaging_postbacks** хоёрыг **Subscribe** болгоно. `feed` асаалттай хэвээр үлдэнэ.
3. Graph API Explorer дээр **Page токеноор** **POST** хүсэлт явуулна:

```
PAGE_ID/subscribed_apps?subscribed_fields=feed,messages,messaging_postbacks
```

Хариу:

```json
{ "success": true }
```

4. Апп **Live** горимд байх ёстой. Development горимд Facebook жинхэнэ мэдэгдэл явуулдаггүй.

## 4. n8n: мэдэгдлийг салаалах

Сэтгэгдэл ба мессеж ижил хаягаар ирдэг тул эхлээд ялгана.

1. `Comment` ба `Extract` хоёрын хоорондох холбоосыг устгана.
2. `Comment`-ийн ард **If** node нэмнэ. Нэр: `Is message`.
3. Нөхцөл (зүүн тал Expression горимд):

```
{{ $json.body.entry[0].messaging ? 'msg' : 'feed' }}
```

**is equal to**

```
msg
```

4. **false** гаралтыг `Extract` руу залгана.

## 5. n8n: мессежийн гинж

`Is message`-ийн **true** гаралтаас дөрвөн node залгана.

### 5.1 Edit Fields, нэр `Msg`

Гурван талбар, утга бүр Expression горимд.

`sender_id`

```
{{ $json.body.entry[0].messaging[0].sender.id }}
```

`payload`

```
{{ $json.body.entry[0].messaging[0].postback?.payload || $json.body.entry[0].messaging[0].message?.quick_reply?.payload || '' }}
```

`text`

```
{{ $json.body.entry[0].messaging[0].message?.text || '' }}
```

### 5.2 If, нэр `Should answer`

Товч дарсан эсвэл мессеж бүхэлдээ мэндчилгээ байх үед л хариулна. Бусад чөлөөт текстийг ажилтанд (эсвэл [AI чатботод](./messenger-ai-bot.md)) үлдээнэ.

Зүүн тал:

```
{{ $json.payload !== '' || /^(цэс|menu|сайн уу|сайн байна уу|sain uu|sain bn uu|sain baina uu|hi|hello)[\s!.?]*$/i.test($json.text.trim()) }}
```

Нөхцөл: **Boolean → is true**

### 5.3 Edit Fields, нэр `Answer`

`Should answer`-ийн **true** гаралтаас. Нэг талбар `reply`:

```
{{ ({
  PRICE: 'Үнийн мэдээлэл: ...',
  DELIVERY: 'Хүргэлтийн нөхцөл: ...',
  LOCATION: 'Манай хаяг: ...',
  OPERATOR: 'Манай ажилтан удахгүй тантай холбогдоно.'
})[$json.payload] || 'Сайн байна уу! Доорх сэдвээс сонгоно уу.' }}
```

### 5.4 HTTP Request, нэр `Send reply`

- **Method:** `POST`
- **URL:** `https://graph.facebook.com/v27.0/PAGE_ID/messages`
- **Authentication:** Generic Credential Type → Header Auth → таны credential
- **Send Body:** асаана → **JSON** → **Using JSON**

```
{
  "recipient": { "id": "{{ $('Msg').item.json.sender_id }}" },
  "messaging_type": "RESPONSE",
  "message": {
    "text": {{ JSON.stringify($json.reply) }},
    "quick_replies": [
      { "content_type": "text", "title": "Үнэ", "payload": "PRICE" },
      { "content_type": "text", "title": "Хүргэлт", "payload": "DELIVERY" },
      { "content_type": "text", "title": "Байршил", "payload": "LOCATION" },
      { "content_type": "text", "title": "Оператор", "payload": "OPERATOR" }
    ]
  }
}
```

**Save** дараад workflow **Active** эсэхийг шалгана.

## 6. Get Started товч, байнгын цэс

Нэг удаа Terminal дээр ажиллуулна. Байнгын цэс ажиллахын тулд Get Started товч заавал тохируулагдсан байх ёстой, тиймээс хоёуланг нэг хүсэлтээр явуулна.

1. Токеныг дэлгэцэд харуулахгүйгээр хувьсагчид оруулна. Enter дараад Page токеноо буулгаж, дахин Enter дарна.

```bash
read -s PAGE_TOKEN
```

2. Токен орсон эсэхийг шалгана. `0` биш тоо гарах ёстой.

```bash
echo ${#PAGE_TOKEN}
```

3. Цэсийг тохируулна.

```bash
curl -X POST "https://graph.facebook.com/v27.0/me/messenger_profile" \
  -H "Authorization: Bearer $PAGE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "get_started": { "payload": "GET_STARTED" },
    "persistent_menu": [{
      "locale": "default",
      "composer_input_disabled": false,
      "call_to_actions": [
        { "type": "postback", "title": "Үнэ", "payload": "PRICE" },
        { "type": "postback", "title": "Хүргэлт", "payload": "DELIVERY" },
        { "type": "postback", "title": "Байршил", "payload": "LOCATION" },
        { "type": "postback", "title": "Оператор", "payload": "OPERATOR" }
      ]
    }]
  }'
```

Хариу:

```json
{ "result": "success" }
```

4. Одоогийн тохиргоог харах:

```bash
curl "https://graph.facebook.com/v27.0/me/messenger_profile?fields=get_started,persistent_menu" \
  -H "Authorization: Bearer $PAGE_TOKEN"
```

## 7. Турших

App Review батлагдах хүртэл зөвхөн апп дээр үүрэгтэй аккаунтаар (admin, developer, tester) туршина. Page-ийн нэрээр биш, хувийн профайлаар бичнэ.

- [ ] Messenger-ээс Page руу "Сайн байна уу" гэж бичихэд цэс 4 товчтой ирнэ
- [ ] Товч бүр зөв хариу буцаана
- [ ] Бичих талбарын хажуугийн ☰ тэмдэг дээр байнгын цэс гарна
- [ ] Шинэ аккаунтад **Get Started** товч харагдана
- [ ] Чөлөөт асуулт бичихэд бот хариулахгүй (ажилтанд үлдэнэ)
- [ ] n8n → **Executions** дээр гүйцэтгэл бүр ногоон

## 8. Цэсээ өөрчлөх

Товч нэмэх, хасах, нэр солихдоо **гурван газар** зэрэг өөрчилнө. `payload` утга гурвууланд нь яг ижил байх ёстой.

| Хаана | Юу |
| --- | --- |
| n8n `Answer` node | `PAYLOAD: 'хариулт'` мөр |
| n8n `Send reply` node | `quick_replies` доторх товч |
| Terminal (6-р хэсгийн curl) | `call_to_actions` доторх товч |

Хязгаарлалтууд:

- Quick reply товчны нэр 20 тэмдэгт хүртэл, нэг мессежид 13 хүртэл товч.
- Байнгын цэсэнд 20 хүртэл товч.
- Хэрэглэгчийн сүүлийн мессежээс хойш ихэвчлэн 24 цагийн дотор л хариулах боломжтой.

Байнгын цэсийг устгах:

```bash
curl -X DELETE "https://graph.facebook.com/v27.0/me/messenger_profile" \
  -H "Authorization: Bearer $PAGE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "fields": ["persistent_menu"] }'
```

## 9. Түгээмэл алдаа

| Алдаа | Шалтгаан | Шийдэл |
| --- | --- | --- |
| `Session has expired` / Authorization failed | n8n credential дахь токены хугацаа дууссан | 2-р хэсгийн аргаар хугацаа дуусахгүй Page токен авч credential-ээ шинэчилнэ |
| `A Page access token is required` | User токен ашигласан | Page токен ашиглана |
| `An active access token must be used` | `$PAGE_TOKEN` хоосон | `read -s PAGE_TOKEN`-ийг ижил Terminal цонхонд дахин ажиллуулна |
| `Object with ID 'me' does not exist` | User токен, эсвэл `pages_messaging` эрхгүй токен | Debugger дээр токены төрөл, Scopes-ийг шалгана |
| Мессеж бичихэд n8n дээр гүйцэтгэл гарахгүй | `messages` талбар асаагүй, Page дахин бүртгэгдээгүй, эсвэл апп Development горимд | 3-р хэсгийг шалгана |
| Товч дарахад хариу ирэхгүй | `payload` утга гурван газарт зөрсөн | 8-р хэсгийн хүснэгтээр тулгана |
| Байнгын цэс харагдахгүй | Get Started товч тохируулаагүй, эсвэл Messenger шинэчлэгдээгүй | 6-р хэсгийг дахин ажиллуулж, Messenger-ээ хаагаад нээнэ |
| Сэтгэгдлийн гинж улаан болсон | `Is message`-ийн false гаралт `Extract`-тай холбогдоогүй | 4-р хэсгийг шалгана |
| Жирийн хэрэглэгчдэд ажиллахгүй | `pages_messaging` Advanced Access аваагүй | App Review-д хүсэлт гаргана |

## 10. Эх сурвалж, холбоосууд

### Meta хэрэгслүүд

- [Meta апп-ууд](https://developers.facebook.com/apps/)
- [Graph API Explorer](https://developers.facebook.com/tools/explorer/)
- [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/)

### Meta баримт бичиг

- [Messenger Profile API](https://developers.facebook.com/docs/messenger-platform/reference/messenger-profile-api/) (Get Started, байнгын цэс тохируулах)
- [Persistent Menu](https://developers.facebook.com/docs/messenger-platform/send-messages/persistent-menu)
- [Welcome Screen ба Get Started товч](https://developers.facebook.com/docs/messenger-platform/discovery/welcome-screen)
- [Send API Reference](https://developers.facebook.com/docs/messenger-platform/reference/send-api) (мессеж илгээх, quick replies)
- [Private Replies](https://developers.facebook.com/docs/messenger-platform/discovery/private-replies) (сэтгэгдэлд чатаар хариулах)
- [Meta Webhooks for Pages](https://developers.facebook.com/docs/pages/webhooks)

### n8n баримт бичиг

- [Webhook node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook)
- [HTTP Request node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest)
- [Edit Fields (Set) node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.set.md)
