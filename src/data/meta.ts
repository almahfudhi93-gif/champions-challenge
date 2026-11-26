import type { Category, Difficulty, RoundKey } from '../types';

export const CATEGORIES: Record<Category, string> = {
  history: 'تاريخ كرة القدم والقوانين',
  worldcup: 'كأس العالم',
  ucl: 'دوري أبطال أوروبا',
  premier: 'الدوري الإنجليزي',
  laliga: 'الدوري الإسباني',
  seriea: 'الدوري الإيطالي',
  europe: 'الدوريات الأوروبية',
  national: 'المنتخبات',
  players: 'اللاعبون',
  stats: 'الأرقام والإحصائيات',
  ballon: 'الكرة الذهبية',
  legends: 'أساطير كرة القدم',
  arab: 'المنتخبات العربية والخليجية',
  asia: 'كرة القدم الآسيوية',
  cups: 'البطولات والكؤوس',
};

export const DIFFICULTY: Record<Difficulty, string> = { 1: 'سهل', 2: 'متوسط', 3: 'صعب' };

export const ROUNDS: Record<RoundKey, { title: string; en: string; desc: string; icon: string }> = {
  mcq: { title: 'ماذا تعرف؟', en: 'What Do You Know?', desc: 'أسئلة مباشرة بأربعة اختيارات', icon: '❓' },
  auction: { title: 'المزاد', en: 'The Auction', desc: 'زايد على عدد الإجابات ثم أثبت معرفتك', icon: '🔨' },
  bell: { title: 'الجرس', en: 'The Bell', desc: 'الأسرع إلى الجرس يجيب أولاً', icon: '🔔' },
  career: { title: 'التعويض: مسيرة لاعب', en: 'Player Career', desc: 'خمّن اللاعب من مسيرته — كلما أسرعت زادت النقاط', icon: '🕵️' },
};

export const SOURCES = {
  FIFA: { name: 'FIFA', url: 'https://www.fifa.com' },
  UEFA: { name: 'UEFA', url: 'https://www.uefa.com' },
  PL: { name: 'Premier League', url: 'https://www.premierleague.com' },
  LALIGA: { name: 'LaLiga', url: 'https://www.laliga.com' },
  SERIEA: { name: 'Lega Serie A', url: 'https://www.legaseriea.it' },
  BUNDES: { name: 'Bundesliga', url: 'https://www.bundesliga.com' },
  LIGUE1: { name: 'Ligue 1', url: 'https://www.ligue1.com' },
  BALLON: { name: 'France Football – Ballon d\'Or', url: 'https://www.francefootball.fr' },
  AFC: { name: 'AFC', url: 'https://www.the-afc.com' },
  CAF: { name: 'CAF', url: 'https://www.cafonline.com' },
  CONMEBOL: { name: 'CONMEBOL', url: 'https://www.conmebol.com' },
  IFAB: { name: 'IFAB – قوانين اللعبة', url: 'https://www.theifab.com' },
  TM: { name: 'Transfermarkt', url: 'https://www.transfermarkt.com' },
  WIKI: { name: 'Wikipedia', url: 'https://ar.wikipedia.org' },
  GUINNESS: { name: 'Guinness World Records', url: 'https://www.guinnessworldrecords.com' },
  RSSSF: { name: 'RSSSF', url: 'https://www.rsssf.org' },
} as const;
export type SourceKey = keyof typeof SOURCES;

export const TEAM_COLORS = ['#f5c542', '#1ea7ff', '#ff4d6d', '#2ee59d', '#b36bff', '#ff8a3d', '#00e0ff', '#ff5ec4'];
