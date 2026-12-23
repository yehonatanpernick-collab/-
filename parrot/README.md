# תוכי אקספרס תל אביב

משחק תעופה תלת־ממדי בדפדפן: מקאו שליח אוסף משלוחים מחנויות ברחוב ומנחית אותם על גגות בתל אביב.

## הרצה

המשחק נטען כמודולים, ולכן צריך שרת סטטי (לא פתיחה ישירה של הקובץ):

    cd parrot && python3 -m http.server 8080

ואז `http://localhost:8080`. three.js נטען מ־jsDelivr, אז נדרש חיבור לאינטרנט.

פרמטרים בכתובת: `?q=low|mid|high` (גרפיקה), `?t=golden|noon|night` (שעה).

אם האחסון לא מגיש קובצי `.glb`, מריצים `node tools/pack.mjs` ומעלים גם את `assets/*.glb.js`. המשחק עובר אליהם לבד.

## מבנה

| קובץ | תוכן |
| --- | --- |
| `js/main.js` | טיסה, מצלמה, משימות, ממשק |
| `js/city.js`, `js/buildings.js`, `js/build.js` | העיר, סוגי הבניינים וחומרי הפנים, הכול בקוד |
| `js/life.js` | עצים, רכבים, הולכי רגל, ציפורים |
| `js/parrot.js` | גוף התוכי וכנפי הנוצות |
| `js/gfx.js` | שמיים, צללים ועיבוד תמונה |
| `js/audio.js` | צלילים מסונתזים |

העיר היא גרסה מכווצת של תל אביב, לא מפה מדויקת.

## קרדיטים

המודלים הבאים מ־Sketchfab, ברישיון [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). כולם פושטו ועובדו עבור המשחק.

- `parrot.glb`: [Parrot](https://sketchfab.com/3d-models/eedf3a271ae742129282ff74ab8603f9), sdpm
- `tree.glb`: [Realistic Tree](https://sketchfab.com/3d-models/d989c0f801d847b9a74992ec4ddcfdfc), danielpetrov
- `palm.glb`: [Realistic Palm Tree 4 Free](https://sketchfab.com/3d-models/917c18d6b2d04d33950dea6e20bc074f), NextSpring
- `crowd.glb`: [Low Detail Animated Crowd](https://sketchfab.com/3d-models/4fe76fdec12d456f9b0db06b45cc53d6), Shahriar Shahrabi
- `waternormals.jpg`: [three.js](https://github.com/mrdoob/three.js), MIT
