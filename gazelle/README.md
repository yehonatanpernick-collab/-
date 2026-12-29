# צבי: הרי ירושלים לפני האדם

משחק תלת-ממד בדפדפן (Three.js, WebGL 2, ללא build). אתם צבי ארץ-ישראלי בהרי ירושלים, בעולם שאף אדם לא חי בו.

הרצה: להגיש את התיקייה `gazelle/` בכל שרת קבצים סטטי, למשל `python3 -m http.server` מתוכה, ולפתוח `index.html`.

- `js/core.js` נתוני עולם, uniforms, תאורה משותפת. `terrain.js` קרקע ומים. `sky.js` אטמוספרה, שמש, ירח, צללים.
- `js/plants.js` עצים ושיחים. `grass.js` עשב ופרחים. `post.js` עיבוד תמונה.
- `js/rig.js` אנימציה פרוצדורלית. `animals.js` התנהגות. `audio.js` צלילים מסונתזים. `guide.js` יומן הטבע. `main.js` המשחק.
- `js/species.js` טבלת 35 מיני העצים והשיחים. [RESEARCH.md](RESEARCH.md) מפרט על מה היא מבוססת.
- `tools/bake_world.py` בונה את `assets/*.bin` מגבהי SRTM. `tools/bake_twigs.*` ו-`tools/pack_twigs.py` בונים את `assets/twig_*.webp` מעלים מצולמים.

## קרדיטים ורישיונות
מודלים מ-Sketchfab (הותאמו: צבע, גודל, דחיסה, שלד). הרשימה המלאה עם קישורים נמצאת במסך התפריט.

| מודל | יוצר | רישיון |
|---|---|---|
| Mountain Gazelle | PortMatt | CC BY-NC-SA |
| Golden Jackal | PortMatt | CC BY |
| Wolf, Lioness, Boar | WildMesh 3D | CC BY-NC |
| Bear, Elk | WildMesh 3D | CC BY |
| Deer | Nyilonelycompany | CC BY-NC |
| Jaguar | Ear.Rodriguez | CC BY |
| Eagle | Asim3d | CC BY |
| Crow | Alexei Ostapenko | CC BY |
| Red-tailed Hawk | osuecampus | CC BY |
| Common fig tree (העלה בלבד) | PlantCatalog | CC BY |

צילומי עלים: ambientCG LeafSet 001, 003, 004, 009, 010, 014, 016, 018, 019, 022, 023, 024 (CC0). מרקמים וסלעים: Poly Haven (CC0). גבהים: SRTM. מנוע: three.js (MIT). בגלל רישיונות המודלים השימוש לא מסחרי בלבד, ושיתוף גרסאות באותם תנאים.
