# מפת השקיעות של ישראל

מדרגת 35 נקודות תצפית לשבעת הימים הקרובים. פותחים את `index.html` בדפדפן, או מריצים `npx serve sunset`.

- `model.js`: שליפת נתונים, אסטרונומיה (NOAA) וציון. רץ בדפדפן וב־Node.
- `sites.js`: מיקומים, גובה וזווית האופק האמיתי לכל כיוון. נוצר על ידי `tools/horizon.py`.
- `app.js`, `style.css`: המפה והממשק.
- `node test.js`: בדיקות. `node snapshot.js`: שומר תחזית אמיתית ל־`snapshot.json`, שמוצגת רק כשאין גישה למקורות (עם תאריך השליפה).

## מקורות
| מקור | מה |
|---|---|
| Open‑Meteo | ECMWF, ICON, GFS, UKMO, Météo‑France: עננים לפי שכבות וגשם |
| MET Norway | הצלבה, וגיבוי כש־Open‑Meteo לא זמין. נשען על ECMWF באזור, ולכן חולק איתו קול אחד |
| Copernicus CAMS (דרך Open‑Meteo) | אובך ואבק, כחמישה ימים קדימה |
| AWS Terrain Tiles | גובה, אופק והתבליט |

משקלות הציון (`score` ב־`model.js`) הם הערכה פיזיקלית ולא כוילו מול תצפיות.
