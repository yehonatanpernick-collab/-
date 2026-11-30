# בונה data/mammals.js ו-data/mgenera.js מתוך data/raw/mammals.json + הערות סוג
import json
M = json.load(open('data/raw/mammals.json'))
GEN = {
 'Erinaceus': ('Erinaceidae','קיפודיים','קיפוד','Eulipotyphla','קיפודים גדולים של אירופה והמזרח התיכון; אוכלי חרקים, חלזונות ופירות.'),
 'Hemiechinus': ('Erinaceidae','קיפודיים','קיפוד חולות','Eulipotyphla','קיפודים קטנים בעלי אוזניים ארוכות, מותאמים לחום ולחול.'),
 'Paraechinus': ('Erinaceidae','קיפודיים','קיפוד מדבר','Eulipotyphla','קיפודי מדבר עם מסכת פנים כהה; עמידים מאוד ליובש.'),
 'Crocidura': ('Soricidae','חדפיים','חדף','Eulipotyphla','חדפים לבני שיניים: אוכלי חרקים זעירים עם חילוף חומרים מהיר מאוד.'),
 'Suncus': ('Soricidae','חדפיים','חדף','Eulipotyphla','כולל את החדף הזעיר – מהיונקים הקלים בעולם.'),
 'Procavia': ('Procaviidae','שפניים','שפן','Hyracoidea','קרובים רחוקים של הפילים; חיים במושבות בסלעים ומתחממים בשמש.'),
 'Lepus': ('Leporidae','ארנביים','ארנבת','Lagomorpha','ארנבות אינן חופרות מחילות; הגורים נולדים מפותחים ובעיניים פקוחות.'),
 'Oryctolagus': ('Leporidae','ארנביים','ארנבון','Lagomorpha','הארנבון האירופי – אבי ארנבוני הבית; חופר מחילות במושבות.'),
 'Hystrix': ('Hystricidae','דורבניים','דורבן','Rodentia','מכרסמים גדולים עם קוצים; ליליים, אוכלים פקעות, שורשים ופירות.'),
 'Sciurus': ('Sciuridae','סנאיים','סנאי','Rodentia','סנאי עצים; בישראל רק הסנאי הזהוב בצפון.'),
 'Dryomys': ('Gliridae','נמנמניים','נמנמן','Rodentia','נמנמנים חיים על עצים ושוקעים בתרדמת חורף ארוכה.'),
 'Eliomys': ('Gliridae','נמנמניים','נמנמן סלעים','Rodentia','נמנמנים עם מסכה שחורה, חלקם חיים במדבר.'),
 'Jaculus': ('Dipodidae','ירבועיים','ירבוע','Rodentia','מכרסמים קופצים על שתי רגליים, מותאמים לחול ולמדבר.'),
 'Allactaga': ('Dipodidae','ירבועיים','ירבוע אוזני','Rodentia','ירבועים גדולי אוזניים של הערבות.'),
 'Nannospalax': ('Spalacidae','חולדיים','חולד','Rodentia','מכרסמים עיוורים תת-קרקעיים; בישראל כמה מינים כרומוזומליים שמתפצלים לפי אקלים.'),
 'Nothocricetulus': ('Cricetidae','אוגריים','אוגר','Rodentia','אוגרים קטנים עם כיסי לחיים לאגירת זרעים.'),
 'Microtus': ('Cricetidae','אוגריים (נבריים)','נברן','Rodentia','נברנים: מכרסמי עשב קצרי זנב, מתרבים מהר ומתפרצים בשנים טובות.'),
 'Chionomys': ('Cricetidae','אוגריים (נבריים)','נברן שלג','Rodentia','נברנים של הרים גבוהים וערמות סלעים.'),
 'Arvicola': ('Cricetidae','אוגריים (נבריים)','נברן מים','Rodentia','נברנים גדולים של שפת מים.'),
 'Acomys': ('Muridae','עכבריים','קוצן','Rodentia','עכברים עם פרווה קוצנית; עור הזנב נקרע בקלות כהגנה מטורפים.'),
 'Gerbillus': ('Muridae','עכבריים (גרביליים)','גרביל','Rodentia','מכרסמי מדבר קטנים עם רגליים אחוריות ארוכות; ליליים.'),
 'Meriones': ('Muridae','עכבריים (גרביליים)','מריון','Rodentia','מריונים: גרבילים גדולים עם ציצה בזנב, חיים במושבות מחילות.'),
 'Psammomys': ('Muridae','עכבריים (גרביליים)','פסמון','Rodentia','אוכל עלי צמחי מלח; פעיל ביום.'),
 'Sekeetamys': ('Muridae','עכבריים (גרביליים)','יפה זנב','Rodentia','גרביל מצוקים עם זנב שעיר ולבן בקצהו.'),
 'Apodemus': ('Muridae','עכבריים','יערון','Rodentia','עכברי יער עם עיניים ואוזניים גדולות; זריזים ומטפסים.'),
 'Mus': ('Muridae','עכבריים','עכבר','Rodentia','העכברים האמיתיים; עכבר הבית התפשט בעולם עם האדם.'),
 'Rattus': ('Muridae','עכבריים','חולדה','Rodentia','חולדות – מינים מוכנסים שהגיעו עם האדם.'),
 'Nesokia': ('Muridae','עכבריים','חולדה קצרת זנב','Rodentia','חולדה חופרת של קרקעות לחות ומלוחות.'),
 'Myocastor': ('Echimyidae','נוטריים','נוטריה','Rodentia','מכרסם מים גדול מדרום אמריקה; הובא לחוות פרווה והתפשט בטבע.'),
 'Canis': ('Canidae','כלביים','כלב','Carnivora','זאבים ותנים; חיים בלהקות או בזוגות ומשמיעים יללות.'),
 'Vulpes': ('Canidae','כלביים','שועל','Carnivora','שועלים: טורפים יחידאיים קטנים, גמישים בתזונה.'),
 'Hyaena': ('Hyaenidae','צבועיים','צבוע','Carnivora','צבועים: אוכלי נבלות בעלי לסת חזקה מאוד.'),
 'Caracal': ('Felidae','חתוליים','קרקל','Carnivora','חתול בינוני עם ציציות אוזניים; צד ציפורים בקפיצות גבוהות.'),
 'Felis': ('Felidae','חתוליים','חתול','Carnivora','חתולי בר קטנים; פעילים בעיקר בלילה.'),
 'Panthera': ('Felidae','חתוליים','פנתר','Carnivora','החתולים הגדולים; הנמר הערבי הוא תת-המין הקטן בסוג.'),
 'Acinonyx': ('Felidae','חתוליים','ברדלס','Carnivora','היונק המהיר ביבשה; נכחד מרוב המזרח התיכון.'),
 'Meles': ('Mustelidae','סמוריים','גירית','Carnivora','גיריות חופרות מאורות גדולות ומשותפות.'),
 'Mellivora': ('Mustelidae','סמוריים','גירית הדבש','Carnivora','טורף עז במיוחד, אוכל כמעט הכול.'),
 'Martes': ('Mustelidae','סמוריים','דלק','Carnivora','דלקים מטפסים היטב ואוכלים גם פירות.'),
 'Vormela': ('Mustelidae','סמוריים','סמור משויש','Carnivora','סמור צבעוני של ערבות; מתריע בתנוחת איום.'),
 'Mustela': ('Mustelidae','סמוריים','סמור','Carnivora','סמורים קטנים וגמישים, צדים מכרסמים במחילותיהם.'),
 'Lutra': ('Mustelidae','סמוריים','לוטרה','Carnivora','לוטרות מים מתוקים; סימנים בגדות הם הדרך העיקרית לגלות אותן.'),
 'Herpestes': ('Herpestidae','נמייתיים','נמייה','Carnivora','נמיות: טורפות יומיות זריזות, אוכלות גם נחשים.'),
 'Equus': ('Equidae','סוסיים','סוס','Perissodactyla','חמורי בר; בישראל הושבה אוכלוסייה של פראים.'),
 'Capra': ('Bovidae','פריים','יעל','Artiodactyla','יעלים: מטפסי צוקים מעולים.'),
 'Gazella': ('Bovidae','פריים','צבי','Artiodactyla','צבאים: פרסתנים קלים ומהירים של שטחים פתוחים.'),
 'Oryx': ('Bovidae','פריים','ראם','Artiodactyla','ראמים: אנטילופות מדבר עמידות; הראם הלבן ניצל מהכחדה בעולם.'),
 'Dama': ('Cervidae','איליים','יחמור','Artiodactyla','היחמור הפרסי כמעט נכחד בעולם והושב בישראל.'),
 'Capreolus': ('Cervidae','איליים','אייל','Artiodactyla','איילים קטנים של יער; הושבו לכרמל.'),
 'Sus': ('Suidae','חזיריים','חזיר','Artiodactyla','חזירי בר: אוכלי כל, חופרים בקרקע ומתרבים מהר.'),
}
ORD = {'Eulipotyphla':'אוכלי חרקים','Hyracoidea':'שפנים','Lagomorpha':'ארנבאים','Rodentia':'מכרסמים','Carnivora':'טורפים','Perissodactyla':'מפריסי פרסה בלתי זוגיים','Artiodactyla':'מפריסי פרסה זוגיים'}
gen = {}
for g, (fam, famHe, he, order, about) in GEN.items():
    gen[g] = dict(fam=fam, famHe=famHe, he=he, order=order, orderHe=ORD[order], about=about, grp='m-'+order)
miss = sorted({m['g'] for m in M} - set(gen))
assert not miss, miss
open('data/mammals.js','w').write('// נוצר ע"י tools/build-mammals.py – יונקי היבשה של ישראל (בלי עטלפים ויונקים ימיים)\nexport const MAMMALS = ' + json.dumps(M, ensure_ascii=False) + ';\n')
open('data/mgenera.js','w').write('// נוצר ע"י tools/build-mammals.py\nexport const MGENERA = ' + json.dumps(gen, ensure_ascii=False) + ';\n')
from collections import Counter
print(len(M), Counter(gen[m['g']]['order'] for m in M))
