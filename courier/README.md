# שליח אקספרס תל אביב

משחק תלת־ממד בדפדפן: שליח על אופניים חשמליים אוסף אוכל מחנויות ברחובות תל אביב, רוכב בין המכוניות, ושולח את המשלוח לגג של הבניין בסל על חבל. משחק מעריצים לא רשמי, בלי קשר ל־Wolt.

## הרצה

המשחק נטען כמודולים, ולכן צריך שרת מקומי (לא פתיחה ישירה של הקובץ):

    cd courier && python3 -m http.server 8000

ואז לפתוח `http://localhost:8000`. צריך אינטרנט לטעינת three.js והגופנים.

## שליטה

| מקש | פעולה |
|---|---|
| W / S או חצים | נסיעה / בלימה ורוורס |
| A / D או חצים | היגוי |
| Shift | טורבו (צורך סוללה) |
| רווח | קפיצה קטנה |
| Q | פעמון |
| V | מבט מהקסדה |
| גרירת עכבר / גלגלת | סיבוב המצלמה / זום |
| R | חזרה לכביש |
| P / M | הפסקה והגדרות / השתקה |

שלט משחק: סטיק שמאלי היגוי, הדק ימני גז, הדק שמאלי בלם ורוורס, A טורבו, B קפיצה, X פעמון, Y מבט, Start הפסקה.

במסך ההפסקה: שעה, גרפיקה, רגישות היגוי, עוצמת צליל, עזרת רכיבה (יישור לכיוון הרחוב ועצירה ליד היעד) ורעידות מצלמה.

בטלפון: ג׳ויסטיק וכפתורי טורבו, בלימה ופעמון.

## קבצים

- `js/main.js` – לולאת המשחק, רכיבה, התנגשויות, מצלמה, ניווט, משלוחים, ממשק
- `js/courier.js` – האופניים, התיק, הקסדה, תנוחת הרוכב, החבילות והסל
- `js/city.js`, `js/buildings.js`, `js/build.js` – העיר, הבניינים וחומרי המשטחים
- `js/shops.js` – פנים החנויות: שש־עשרה תפאורות תלת־ממד שמצולמות פעם אחת בטעינה ומוצבות בחדרים שמאחורי חלונות הראווה; וטעינת הטקסטורות
- `js/life.js` – תנועה, רמזורים, אנשים, ציפורים
- `js/trees.js` – עצי תל אביב, גדלים בקוד: פיקוס השדרות, שקמה, צאלון, סיגלון, מכנף, וושינגטוניה
- `js/decor.js` – בוגנוויליות, שיחים, ערוגות וציורי קיר
- `js/gfx.js` – שמיים, צללים, השתקפויות, אפקטים; `js/audio.js` – צליל
- `tools/pack.mjs` – יוצר עותקי `.glb.js` לשרתים שלא מגישים `.glb`

פרמטרים לכתובת: `?q=low|mid|high`, `?t=golden|noon|rain|night`.

## קרדיטים

העיר, האופניים, התיק, הקסדה, האוטובוס, הקטנוע, השוק, פנים החנויות והסל נבנו בקוד. דגמים וטקסטורות מ־Sketchfab ברישיון [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), שעברו פישוט, שינוי תנוחה וצביעה:

- אנשים, Renderpeople: [Nathan](https://sketchfab.com/3d-models/143a2b1ea5eb4385ae90a73657aca3bc), [Eric](https://sketchfab.com/3d-models/a46bc9f67aaa415bb4f3241eef900e7f), [Sophia](https://sketchfab.com/3d-models/dc448c3be0e74f96a55fb475a13433cf), [Carla](https://sketchfab.com/3d-models/acf520f450d14dd799f98a6fede3edf5), [Claudia](https://sketchfab.com/3d-models/c659bd0accab47c6bbe390cf822a2b92)
- מכוניות: [Toyota Corolla E180](https://sketchfab.com/3d-models/36f95efb0585464cae43a25a3b3392e8) (armoredwave), [Ford Ecosport](https://sketchfab.com/3d-models/3f06f5bc72274089b06e4bc838ea4223) ו־[Suzuki SX4](https://sketchfab.com/3d-models/f3e6146da4dd4f998937790319c9a533) (BHP3D), [Transporter Van](https://sketchfab.com/3d-models/8c4e2162cea4498395cc5bc8064a6c20) (VIS-All), [Milano '95](https://sketchfab.com/3d-models/122a22d210234596ad23623588d0d166) (DanielZhabotinsky)
- צמחייה: [Realistic Palm Tree 4 Free](https://sketchfab.com/3d-models/917c18d6b2d04d33950dea6e20bc074f) (NextSpring)
- טקסטורות: [Asphalt05](https://sketchfab.com/3d-models/ec35da7ebfe14a7db0bd88a2d4595478) ו־[Sand07](https://sketchfab.com/3d-models/2ec05dcd936f4cdd890dc400d60ed2cc) (Publicdomaintextures), [White plaster wall](https://sketchfab.com/3d-models/dc00c7d7f8e7436797a458636d7ee4cc) (NewbStyle)
- three.js, טקסטורת הדשא ונורמלי המים: three.js (MIT)
