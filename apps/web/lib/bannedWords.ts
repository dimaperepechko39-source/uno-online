/**
 * Starting bad-word list for the chat (from Monotopia's list). Staff edit it in the admin
 * panel (Адмінка → Чат); this list applies until the first save there.
 * A plain entry is a root (matches inside longer words); "=word" matches the whole word only,
 * used for short words that hide inside ordinary ones (підр → підручник, spic → spice).
 */
export const DEFAULT_BANNED_WORDS: string[] = [
  // Українська: расизм та національна ненависть
  'негр', 'нігер', 'чурка', 'хач', 'москаль', 'жид',
  // Українська: гомофобія та трансфобія
  '=підр', '=підри', 'підор', 'підорас', 'гомік', 'підрила', 'трансуха',
  // Українська: образи та приниження
  'виродок', 'дегенерат', '=даун', '=дауни', 'дебіл', 'імбецил', 'шлюха', 'повія', 'мразота',
  // Російська
  'ниггер', 'узкоглазый', 'черножопый',
  '=пидр', '=пидры', 'пидор', 'пидорас', 'гомик', 'педик', 'трансуха',
  'дебил', 'идиот', 'ублюдок', 'мразь', 'проститутка', '=чмо', '=чмошник', 'уебок', 'хуесос', 'мудак',
  // English: racial slurs
  'nigger', 'nigga', 'niggers', 'niggaz', '=coon', '=coons', 'darkie', '=spic', '=spics', '=chink', '=chinks',
  '=gook', '=gooks', 'wetback', '=kike', '=kikes', 'jigaboo', '=paki', '=pakis', '=cracker',
  // English: homophobic and transphobic slurs
  'faggot', '=fag', '=fags', '=dyke', '=dykes', 'tranny', 'shemale',
  // English: disability-related slurs
  'retard', 'mongoloid',
  // English: general insults
  'bitch', 'whore', 'slut', 'cunt', 'motherfucker', 'fuckface', 'dumbass', 'dipshit', 'asshole', 'bastard',
];

/** Ordinary words that contain a root above and must stay visible. */
export const DEFAULT_ALLOWED_WORDS: string[] = [
  'хачапурі', 'хачапури', 'жидк', 'нігерія', 'нигерия', 'nigeria', 'педикюр', 'scunthorpe', 'retardant',
];
