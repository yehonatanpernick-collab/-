# רעם בקניון — קרב אוויר בגרנד קניון

משחק תלת־ממד בדפדפן (three.js): מטוסי קרב מעל הגרנד קניון, על נתוני גובה אמיתיים.

## הרצה
```
cd canyon
python3 -m http.server 8000
```
ופתחו <http://localhost:8000>. (פתיחה ישירה של הקובץ לא עובדת — הדפדפן חוסם טעינת נכסים מקומיים. three.js נטען מ־jsDelivr, ולכן נדרש חיבור לאינטרנט.)

## שליטה
| מקש | פעולה |
|---|---|
| ↑ ↓ / W S | אף למטה / למעלה |
| ← → / A D | גלגול |
| Q E | סבסוב |
| Shift / X | מבער אחורי / בלם |
| רווח | תותח |
| F | טיל (ננעל כשהמטרה מול האף) |
| G | נורים נגד טילים |
| C | מצלמה: מעקב / תא טייס / קולנועית |
| P / M | השהיה / השתקה |

בטלפון יש ג'ויסטיק וכפתורי מגע; בקר משחק נתמך.

## נכסים ורישיונות
- מודלים (CC BY 4.0), מאת [andertan](https://sketchfab.com/andertan) ב־Sketchfab, אחרי דחיסה והקטנת טקסטורות:
  [F-16E/F](https://sketchfab.com/3d-models/lockheed-martin-f-16ef-fighting-falcon-d54c72e055a647ad9173e01548e50db3),
  [F-22](https://sketchfab.com/3d-models/lockheed-martin-f-22-raptor-7e7b3c372e374dda98e70208d09cfdcf),
  [Su-57](https://sketchfab.com/3d-models/sukhoi-su-57-felon-09d546b4355c4fa6882ca46e05069bee).
- גובה: [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (USGS 3DEP ואחרים). אפייה מחדש: `python3 tools/bake_terrain.py`.
- צילומי אוויר: USGS The National Map (נחלת הכלל). טקסטורת סלע: [ambientCG Rock029](https://ambientcg.com/view?id=Rock029) (CC0). אפייה מחדש: `python3 tools/bake_textures.py`.
- שכבות הסלע, השמיים, המים, האפקטים והצליל נוצרים בקוד.
