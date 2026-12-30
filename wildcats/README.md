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

אפשר לקבוע איכות, חתול ושעה בכתובת: `?q=low|mid|high|ultra&cat=snow|tiger|lynx|puma|caracal|sand|leopard|cheetah|jaguar|ocelot|clouded&hour=dawn|noon|dusk|night`.

ארבע שעות ביום: זריחה, צהריים, שקיעה ולילה. בכל מקום האור, השמיים, הערפל וצבע הצללים שונים.

## החתולים

לכל מין גוף משלו: המידות נקבעו לפי גובה הכתף, אורך הגוף והזנב של החיה האמיתית, בקנה מידה של 1:1.

| חתול | גובה כתף | גוף וראש | זנב |
|---|---|---|---|
| טיגריס סיבירי | 100 ס״מ | 190 | 98 |
| ברדלס סהרה | 78 | 125 | 70 |
| יגואר | 70 | 145 | 62 |
| פומה | 68 | 130 | 75 |
| שונר | 65 | 105 | 20 |
| נמר שלג | 60 | 110 | 95 |
| נמר המדבר | 55 | 110 | 80 |
| קרקל | 45 | 75 | 28 |
| אוצלוט | 45 | 80 | 36 |
| נמר ענן | 45 | 85 | 75 |
| חתול חולות | 27 | 46 | 28 |

`assets/<מין>_body.json` הוא צורת הגוף, מפרקי השלד ושורשי השפם; `assets/<מין>.webp` הוא הפרווה. `assets/faces.webp` הוא תמונות הפנים שבתפריט, צילומים מתוך המשחק עצמו.

## מבנה

- `js/world.js`: צורת הארץ (הרים, קניונים, דיונות), מים והשתקפויות, שלג, עקבות
- `js/fir.js`: אשוחים שנבנים מאלפי ענפונים קטנים, כל אחד מכופף ומוצל בנפרד
- `js/ground.js`: פני הקרקע: שכבות של שלג, חול, עלים, אזוב וסלע מתוך סריקות
- `js/flora.js`: עצים בשלוש רמות פירוט, צמחים, אבנים, והתנגשויות איתם
- `js/sky.js`: שמיים מצולמים, זוהר צפוני, והאור שהם נותנים לעולם
- `js/birds.js`: ציפורים בשמיים: עיטים מעל ההרים, נשרים מעל המדבר, שורת אנפות מעל היער
- `js/rig.js`: מנוע ההליכה: כל רגל נדרכת וננעלת לקרקע בנפרד, לחתולים ולטרף
- `js/animals.js`: פרווה, שלד ותנועת החתולים, הטרף
- `js/post.js`: תאורה סופית ועומק שדה; `js/audio.js`: צליל מסונתז
- `js/game.js`: חוקי המשחק, מצלמה, קלט וממשק
- `tools/sky.py`, `tools/ground.py`, `tools/bake/`: הופכים צילומי שמיים, חומרי קרקע, עצים וצמחים סרוקים (לפעמים מיליוני משולשים) לקבצים קטנים שדפדפן מצייר מהר
- `tools/erode.py`: חותך ערוצים ורכסים בהרים הקרים כמו מים וקרח; `tools/bake/fir.py`: מצייר את ענפוני האשוח מחט אחר מחט
- `tools/skyfix.py`: מנקה את קו האופק של שמיים מוכנים ומכוון את הגוון שלהם; `tools/bodies.py`: ליטוש אחרון לגופי החתולים (קו גב מעוגל, מפרקים חלקים, בסיס זנב טבעי)
- `tools/pack.py`: אורז מודלים (`.glb`) ל־`assets/*.json` ולתמונות. קובצי `.glb` לא נשלחים למבקרים בקישור ציבורי

## קרדיטים

המודלים והטקסטורות עובדו ממקורות ב־Sketchfab ברישיון [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):
Tiger rebuilt (kenchoo), [Eurasian Lynx - Standing 3D Model](https://sketchfab.com/3d-models/47fc38bfdc7b4a8b971c2ff917176de6) (s8819296), [Realistic Cheetah - Spotted Big Cat](https://sketchfab.com/3d-models/6903ae10e89a484aada8830b3215d2c2) (s8819296), [Jaguarsf](https://sketchfab.com/3d-models/194775ef066e41cf8f4e6f69608f3310) (kenchoo), [Bengal cat](https://sketchfab.com/3d-models/700819fd4fc749ab9aeef22fea18b030) (3dYaroslav), [Puma Gray](https://sketchfab.com/3d-models/90f0fd2c4ce24d05acce011256953ca5) (Novaky), [black panther](https://sketchfab.com/3d-models/7fca11c89cca4362a525c891a8345112) (kenchoo), [Prowling Leopard 3D Model Free](https://sketchfab.com/3d-models/d02a9709556348968fef810684b4e3fa) (rt699448), [Camouflaged-leopard](https://sketchfab.com/3d-models/89b59872815b4a3295d6dc5b65d979e8) (eyork4633), Realistic Animated Elk / Doe Animated / BigHorn Animated (WildMesh_3D), Deer Animated Cel Shading (WildMesh_3D), Black Rat (Nestaeric), Acacia tree (evolveduk), Hare (animated) (bluekiwi.dog), Capybara (Ear.Rodriguez), Wild Boar - Male (Dakta.Grower.Nzl), Tropical Plants Pack M02P (MozzarellaARC), Tropical Plant monstera deliciosa (evolveduk), Banana Plant (evolveduk), Taro (The_Structure_World). קישורים מלאים במסך הקרדיטים במשחק.

שמיים, עצים, צמחים, אבנים וחומרי קרקע הם סריקות של העולם האמיתי ברישיון CC0 (נחלת הכלל):
- [Poly Haven](https://polyhaven.com): צילומי השמיים; `marble_cliff_01` (סלע ההרים); `fir_tree_01` (קליפה), `jacaranda_tree`, `tree_small_02`, `fir_sapling`, `searsia_burchellii`, `searsia_lucida`; `fern_02`, `calathea_orbifolia_01`, `anthurium_botany_01`, `pachira_aquatica_01`, `weed_plant_02`, `shrub_sorrel_01`, `shrub_02`, `shrub_03`, `grass_medium_01`, `grass_medium_02`, `wild_rooibos_bush`, `othonna_cerarioides`, `dry_branches_medium_01`; `namaqualand_boulder_02` עד `06`, `namaqualand_rocks_01`, `namaqualand_stones_01`, `boulder_01`, `rock_09`, `dead_tree_trunk_02`; ורוב חומרי הקרקע.
- [ambientCG](https://ambientcg.com): שלג וסלע.

גופנים: Frank Ruhl Libre ו־Assistant, רישיון SIL OFL (`assets/fonts-OFL.txt`).

מנוע: three.js, רישיון MIT (`lib/LICENSE`).
