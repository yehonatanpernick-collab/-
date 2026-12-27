# דם ומלח

משחק פיראטים תלת־ממדי בדפדפן (three.js, WebGL 2). להרצה מקומית:

    cd pirates && python3 -m http.server 8000

ואז http://localhost:8000 (פתיחה ישירה של הקובץ לא תעבוד, כי הדפדפן חוסם טעינת מודלים מ־file://).

- `js/config.js` – כל ערכי האיזון והסיפור
- `js/ocean.js` – הדמיית הגלים, אותה רשימת גלים ל־GPU ולציפה
- `js/ships.js`, `js/fx.js`, `js/sky.js`, `js/world.js`, `js/gfx.js`, `js/audio.js`, `js/main.js`

## קרדיטים
- ספינות, אביזרים, סלעים, שמיים וטקסטורות: Poly Haven, CC0
- Coconut Palm – evolveduk, CC BY 4.0, https://sketchfab.com/3d-models/coconut-palm-26e787f2ff2e4c0fb004c3b0210805a3
- Great White Shark – Mateus Schwaab, CC BY 4.0, https://sketchfab.com/3d-models/great-white-shark-e4f107a6d87b424fb165aba9a53d0665
- Seagulls animated – vicente betoret ferrero, CC BY 4.0, https://sketchfab.com/3d-models/seagulls-animated-73aed843190a4dfda55f2b65cc0f8d63

המודלים עברו דחיסה, הקטנת טקסטורות ודילול.
