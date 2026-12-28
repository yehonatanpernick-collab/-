# טורפי הפסגות

משחק ציד תלת־ממדי בדפדפן: אחד־עשר חתולים בשלושה עולמות: הרים קרים, מדבר ויער טרופי. כל חתול במקום שבו הוא חי ומול הטרף שחי שם.

| חתול | מקום | טרף |
|---|---|---|
| נמר שלג | ההימלאיה | יעל סיבירי, ארנבת צמרית |
| טיגריס סיבירי | טייגת עמק האמור | אייל קורא, אייל סיקה |
| שונר | יערות הצפון | ארנבת שלג, אייל הכרמל |
| פומה | הרי הרוקי | אייל פרד, כבש גדול־קרניים |
| קרקל | מדבר סלעי | צבי מדבר, ארנבת מדבר |
| חתול חולות | דיונות | פסמון, ארנבת מדבר |
| נמר המדבר | קניוני מדבר יהודה | יעל נובי, שפן סלע |
| ברדלס סהרה | מישורי הסהרה | צבי דמה, ארנבת מדבר |
| יגואר | יערות האמזונס | קפיברה, פקארי |
| אוצלוט | יער העננים | אגוטי, חולדה קוצנית |
| נמר ענן | יערות בורנאו | מונטיאק, קנצ׳יל |

## הרצה

אין שלב בנייה. מתיקיית `wildcats`:

    npx http-server .        # או: python3 -m http.server

ואז לפתוח את הכתובת שמופיעה. פתיחה ישירה של `index.html` מהדיסק לא תעבוד, כי הדפדפן חוסם טעינת מודולים.

| מקש | פעולה |
|---|---|
| WASD, עכבר | תנועה ומבט |
| C / Shift | התגנבות / ריצה |
| רווח או לחיצה שמאלית | זינוק ואחיזה |
| E / Q / R | אכילה / חושים / שאגה |

אפשר לקבוע איכות וחתול בכתובת: `?q=low|mid|high|ultra&cat=snow|tiger|lynx|puma|caracal|sand|leopard|cheetah|jaguar|ocelot|clouded`.

## מבנה

- `js/world.js`: קרקע, שמיים, יער, מדבר, ג׳ונגל, מים, שלג, עקבות
- `js/rig.js`: מנוע ההליכה: כל רגל נדרכת וננעלת לקרקע בנפרד, לחתולים ולטרף
- `js/animals.js`: פרווה, שלד ותנועת החתולים, הטרף
- `js/post.js`: תאורה סופית ועומק שדה; `js/audio.js`: צליל מסונתז
- `js/game.js`: חוקי המשחק, מצלמה, קלט וממשק

## קרדיטים

המודלים והטקסטורות עובדו ממקורות ב־Sketchfab ברישיון [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):
Tiger rebuilt (kenchoo), Realistic Animated Elk / Doe Animated / BigHorn Animated (WildMesh_3D), Deer Animated Cel Shading (WildMesh_3D), Black Rat (Nestaeric), Acacia tree (evolveduk), Hare (animated) (bluekiwi.dog), Spruce Trees (Cyber_Int), Valley Gray Cliff (c3posw01), Snowy Fallen Tree (Mart1n3D), Tiled PBR material Cliff (XY01), Snow01 (Publicdomaintextures), Capybara (Ear.Rodriguez), Wild Boar - Male (Dakta.Grower.Nzl), Jungle Tree (kobaltsecond6c7d6150917a4267), Tropical Plants Pack M02P (MozzarellaARC), Tropical Plant monstera deliciosa (evolveduk), Banana Plant (evolveduk), Taro (The_Structure_World), Jungle Ground 2 tailable sides (iGauravRajput). קישורים מלאים במסך הקרדיטים במשחק.
מנוע: three.js, רישיון MIT (`lib/LICENSE`).
