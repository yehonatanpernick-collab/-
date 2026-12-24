# מפרץ ענבר (Amber Bay)

משחק עולם פתוח מקורי בתלת־ממד לדפדפן: אי עם עיר, חוף, נמל, כפרים והרים. בלי משימות.

## הרצה

המשחק בנוי ממודולים של ES ולכן צריך שרת קבצים סטטי:

```
cd amber-bay
python3 -m http.server 8000
```

ואז לפתוח את http://localhost:8000

## מבנה

- `index.html` – הדף, העיצוב והתפריטים
- `js/main.js` – אתחול, קלט, שחקן, מצלמה ולולאת המשחק
- `js/layout.js`, `js/world.js`, `js/materials.js`, `js/grass.js` – מפת האי, הבנייה והחומרים
- `js/sky.js`, `js/render.js`, `js/fx.js` – שמיים, מזג אוויר, מים, עיבוד תמונה ואפקטים
- `js/vehicles.js`, `js/traffic.js`, `js/graph.js` – פיזיקת רכב, סירה ומסוק, ותנועה ברחובות
- `js/people.js`, `js/police.js` – הולכי רגל, קרב ומשטרה
- `js/audio.js`, `js/ui.js` – סאונד ורדיו מסונתזים, תצוגה ותפריטים
- `js/credits.js` – קרדיטים למודלים של צד שלישי (CC BY 4.0). מוצגים גם בתוך המשחק, בלשונית "קרדיטים"
- `lib/` – three.js (רישיון MIT)
- `assets/` – מודלים, אנימציות וטקסטורות

הדמויות והתנועות מבוססות על Microsoft Rocketbox (רישיון MIT).
