// When a viewpoint closes. Written by hand, read on 2027-01-01 from the pages named here; the parks keep the same two seasons, which change with the clock.
// gate(id, date, sunset) -> null for a place that is always open, or { at, shut, text }: shut = it closes before the colours end, half an hour after sunset.
(function (g) {
  const TZ = 'Asia/Jerusalem', MIN = 60e3, hour = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' });
  const offset = date => +hour.format(Date.parse(date + 'T12:00:00Z')) - 12, month = date => +date.slice(5, 7), weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();
  const park = date => (offset(date) === 3 ? 17 : 16) - (weekday(date) === 5);                // parks.org.il: 17:00 in summer, 16:00 in winter, an hour less on Friday
  const HOURS = {
    nimrod: park, arbel: park, castel: park, 'beer-sheva': park, masada: park, apollonia: park, lachish: park,
    achziv: date => month(date) === 7 || month(date) === 8 ? 19 : park(date),                 // parks.org.il
    ashkelon: date => month(date) >= 5 && month(date) <= 10 ? 22 : park(date),                // parks.org.il
    muhraka: date => weekday(date) === 0 ? 0 : 16,                                            // the monastery: 9:00 to 16:00, closed on Sunday
    bental: date => offset(date) === 3 ? 17 : 16,                                             // brownhotels.com: the gate shuts by itself
    'rosh-hanikra': date => month(date) >= 6 && month(date) <= 8 ? 19 : 17,                   // rosh-hanikra.com
    'nabi-samuel': 'התצפית נסגרת שעה לפני השקיעה',                                               // parks.org.il
    yoash: 'אסור ללכת בשמורה אחרי החשכה, והירידה מההר תלולה',                                      // parks.org.il
    meron: 'את מסלול הפסגה מתחילים לכל המאוחר שלוש שעות לפני החשכה',                                // pop.education.gov.il
  };
  // Open only while it is light: one can watch the sun go down there, and then it is time to leave. parks.org.il
  const LIGHT = { 'sde-boker': 'הגן פתוח בשעות האור בלבד, אז יוצאים ממנו סמוך לשקיעה' };
  function gate(id, date, sunset) {
    if (id in LIGHT) return { shut: false, text: LIGHT[id] };
    const h = HOURS[id]; if (!h) return null;
    if (typeof h === 'string') return { shut: true, text: h };
    const at = h(date); if (!at) return { shut: true, text: 'המקום סגור בימי ראשון' };
    const t = Date.parse(date + 'T00:00:00Z') + (at - offset(date)) * 60 * MIN, shut = t < sunset + 30 * MIN;
    return { at: t, shut, text: `${id === 'bental' ? 'השער' : 'המקום'} נסגר ב־${at}:00${shut ? t < sunset ? ', לפני השקיעה' : ', מיד אחרי השקיעה' : ''}${id === 'rosh-hanikra' ? ', והרכבל האחרון שעה לפני כן' : ''}` };
  }
  g.SunsetHours = { gate }; if (typeof module !== 'undefined') module.exports = g.SunsetHours;
})(typeof globalThis !== 'undefined' ? globalThis : this);
