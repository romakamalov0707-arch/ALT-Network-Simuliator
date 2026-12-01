// Жабдық каталогы (ТЗ 3). Өндіруші деректері жобаның модельдік жорамалдарынан бөлек сақталады.
// Модель коэффициенттерінің өздері defaultScenario.json профильдерінде.
import type { ProfileId } from '../model/types';

export interface EquipmentImage { src: string; caption: string; source: string; sourceUrl: string }

export interface EquipmentInfo {
  name: string;
  radio: string;
  antenna: string;
  paths: string;
  passport: string;
  /** Өндірушінің ашық дереккөздеріндегі сипаттамалар. */
  vendorSpecs: string[];
  /** Жобаның математикалық моделінде қабылданған шартты мәндер. */
  modelParams: string[];
  maxPower_W: number;
  maxPowerNote: string;
  duplex: string;
  band: string;
  purpose: string;
  principle: string;
  why: string;
  alternative: string;
  rejectReason: string;
  unverified: boolean;
  images: EquipmentImage[];
  /** Фото жоқ болса — қолтаңбалы 2D сызба түрі. */
  schematic: 'dot4442' | 'dot4479' | 'kathrein' | null;
  sources: string[];
}

export const EQUIPMENT: Record<ProfileId, EquipmentInfo> = {
  'LTE-out': {
    name: 'Ericsson Radio 4464 + Kathrein 80010682',
    radio: 'Ericsson Radio 4464',
    antenna: 'Kathrein 80010682',
    paths: '4T4R',
    passport: 'B3 конфигурациясы 4×100 Вт дейін (өндіруші). Kathrein 80010682: 4 порт, 1695–2690 МГц (кейінгі парақтарда 1710–2690), номиналы 16,5 dBi, көлденең сәуле 65°, электрлік еңкею 0–12°, 7-16 қосқыштары.',
    vendorSpecs: [
      'Radio 4464: сыртқы, 4 портты көпдиапазонды радиомодуль',
      'B3 үшін 4×100 Вт конфигурациясы (барлық диапазондардың қосынды қуаты емес)',
      'Kathrein 80010682: 1695–2690 МГц, 16,5 dBi, көлденең сәуле 65°',
      'Электрлік еңкею 0–12°, 7-16 қосқыштары',
    ],
    modelParams: [
      'Жобалық қосынды RF-қуат P0 = 80 Вт (4×20 Вт)',
      'EIRP_RS0 = 30 дБм — бір анықтамалық ресурстағы шартты мән',
      'UL қабылдау күшейту коэффициенті 16,5 dBi',
      'η = 2 бит/с/Гц, k_DL = 1 → 40 Мбит/с бір ұяшыққа',
      'Диаграмма: 3GPP TR 38.901 пішіні, 65°, ең үлкен әлсіреу 30 дБ',
    ],
    maxPower_W: 400,
    maxPowerNote: 'B3 үшін 4×100 Вт — барлық диапазондардың қосынды қуаты емес.',
    duplex: 'FDD',
    band: 'B3: DL 1840–1860 МГц, UL 1745–1765 МГц (мысал)',
    purpose: 'Кампустың ашық аумағын және ғимараттардың сыртқы бөлігін 4G LTE-мен бағытталған түрде қамту.',
    principle: 'Радиомодуль базалық жолақтағы сигналды 1800 МГц радиожиілікке түрлендіреді және күшейтеді; бағытталған панельдік антенна энергияны 65° секторға шоғырландырады. FDD: жүктеу (DL) мен жіберу (UL) әртүрлі жиіліктерде бір мезгілде жүреді.',
    why: 'B3 диапазоны, төрт тракт, қуатты реттеу, қажетті блоктарға бағытталған қамту және қажетсіз бағытқа аз сәулелену.',
    alternative: 'Барлық бағытты антенна; қарапайым 2T2R радиомодуль.',
    rejectReason: 'Барлық бағытты антенна бағытты басқара алмайды; 2T2R аз жүктемеде жеткілікті болуы мүмкін, бірақ икемділігі төмен.',
    unverified: false,
    images: [
      { src: './equipment/radio-4464.jpg', caption: 'Ericsson Radio 4464', source: 'Ericsson, ресми өнім беті', sourceUrl: 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/macro/remote-radio/radio-4464' },
    ],
    schematic: 'kathrein',
    sources: ['[3] Ericsson Radio 4464', '[5] Kathrein каталогы 2017'],
  },
  'NR-out': {
    name: 'Ericsson AIR 3267',
    radio: 'Ericsson AIR 3267',
    antenna: 'кіріктірілген белсенді антенна (Massive MIMO)',
    paths: '32T32R',
    passport: '3400–4100 МГц, 128 элемент, 240 Вт. 32 тракт бір пайдаланушыға 32 ағын дегенді білдірмейді; төлқұжаттағы максимал RF-қуат бір RE-нің EIRP мәніне тең емес.',
    vendorSpecs: [
      'Интеграцияланған Massive MIMO TDD радио + антенна',
      '3400–4100 МГц (n78 кіреді)',
      '32T32R, 128 антенна элементі',
      'Максимал RF-қуат 240 Вт',
    ],
    modelParams: [
      'Жобалық RF-қуат P0 = 80 Вт',
      'EIRP_RS0 = 34 дБм — бір анықтамалық ресурстағы шартты мән',
      'UL қабылдау күшейту коэффициенті 20 dBi',
      'η = 4 бит/с/Гц, k_DL = 0,75 (TDD) → 300 Мбит/с',
      'Beamforming элементтер бойынша модельденбейді',
    ],
    maxPower_W: 240,
    maxPowerNote: 'Төлқұжат бойынша 240 Вт.',
    duplex: 'TDD',
    band: 'n78: 3600–3700 МГц (мысал)',
    purpose: 'Ашық аумақта және тығыз аудиторияда 5G NR-дің кең жолақты өткізу қабілетін қамтамасыз ету.',
    principle: 'Көп элементті антенна әр пайдаланушыға бағытталған сәуле қалыптастырады (beamforming); Massive MIMO бір уақытта бірнеше ағын береді. TDD: DL мен UL бір жиілікте уақыт бойынша кезектеседі.',
    why: 'n78, кең жолақ, тығыз аудитория үшін Massive MIMO және beamforming, кіріктірілген белсенді антенна.',
    alternative: 'Пассивті антенна + жеке радиомодуль; қарапайым MIMO.',
    rejectReason: 'Арзанырақ болуы мүмкін, бірақ жоғары жүктемеде икемділігі аз; өлшеусіз сандық артықшылық айтылмайды.',
    unverified: false,
    images: [
      { src: './equipment/air-3267.jpg', caption: 'Ericsson AIR 3267', source: 'Ericsson, ресми өнім беті', sourceUrl: 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/macro/massive-mimo/air-3267' },
    ],
    schematic: null,
    sources: ['[4] Ericsson AIR 3267'],
  },
  'LTE-in': {
    name: 'Ericsson Radio Dot 4442',
    radio: 'Ericsson Radio Dot 4442 (B3/B7 нұсқасы)',
    antenna: 'кіріктірілген',
    paths: '2T2R (SKU тексеріледі)',
    passport: 'B3 кандидаты, бұрын талқыланған деректер бойынша 2×17 дБм; төлқұжат қажет.',
    vendorSpecs: [
      'Radio Dot System отбасы: ішкі шағын радиотүйін',
      'IRU және baseband арқылы жұмыс істейді; қуат пен деректер бір кабель арқылы',
      'B3/B7 нұсқасы — кандидат, нақты SKU тексеріледі',
    ],
    modelParams: [
      'Жобалық RF-қуат P0 = 0,1 Вт',
      'EIRP_RS0 = −11 дБм (шартты)',
      'Шартты бағытсыз (A_dir = 0), UL күшейту 3 dBi',
      'η = 2, k_DL = 1 → 40 Мбит/с',
      'Бір нысан = бір есептік радиотүйін (сатып алу тізімі емес)',
    ],
    maxPower_W: 0.1,
    maxPowerNote: 'Тексерілмеген ішкі жабдық: модельдік шек 0…P0.',
    duplex: 'FDD',
    band: 'B3: DL 1840–1860 МГц',
    purpose: 'Қабаттар мен жертөлелерді ішінен 4G LTE-мен жергілікті қамту.',
    principle: 'Төбеге орнатылған шағын радиотүйін телефонмен қысқа қашықтықта байланысады; сигнал кабель арқылы IRU-ға, одан baseband-ке жетеді. Көп жабын арқылы өтудің қажеті жоқ.',
    why: 'Қабаттар мен жертөлелерді жергілікті LTE-мен қамту, аз қуат, көп жабын арқылы өтудің қажеті жоқ.',
    alternative: 'Тек сыртқы LTE; таратылған антенна жүйесі (DAS).',
    rejectReason: 'Тек сыртқы LTE терең қамтуға немесе жеткілікті сыйымдылыққа кепілдік бермейді.',
    unverified: true,
    images: [],
    schematic: 'dot4442',
    sources: ['[5] Ericsson Radio Dot System', '[5] Indoor Radio Unit'],
  },
  'NR-in': {
    name: 'Ericsson Radio Dot 4479',
    radio: 'Ericsson Radio Dot 4479 (B78L кандидаты)',
    antenna: 'кіріктірілген',
    paths: '4T4R (SKU тексеріледі)',
    passport: 'Кандидат 4×250 мВт; төлқұжат пен 3600–3700 МГц үйлесімділігі расталуы керек.',
    vendorSpecs: [
      'Radio Dot System отбасы: ішкі шағын 5G радиотүйін',
      'IRU арқылы қосылады',
      'B78L модификациясы және 3600–3700 МГц үйлесімділігі расталмаған',
    ],
    modelParams: [
      'Жобалық RF-қуат P0 = 1 Вт',
      'EIRP_RS0 = 0 дБм (шартты)',
      'Шартты бағытсыз, UL күшейту 5 dBi',
      'η = 3, k_DL = 0,75 → 225 Мбит/с',
    ],
    maxPower_W: 1,
    maxPowerNote: 'Тексерілмеген ішкі жабдық: модельдік шек 0…P0.',
    duplex: 'TDD',
    band: 'n78: 3600–3700 МГц',
    purpose: 'Студенттер көп жиналатын қабаттарда 5G NR-дің жоғары сыйымдылығын беру.',
    principle: 'Dot n78 жолағында телефонмен TDD режимінде байланысады; 100 МГц кең жолақ бір ұяшыққа жоғары өткізу қабілетін береді. Деректер IRU арқылы gNB-ге беріледі.',
    why: 'Студенттер көп жиналатын жерлерде жергілікті NR, таңдалған жолақтың жоғары сыйымдылығы.',
    alternative: 'Тек сыртқы n78; тек Wi-Fi.',
    rejectReason: 'Сыртқы n78 жабындар арқылы нашар өтеді; Wi-Fi таңдалған мобильді радиоинтерфейсті қамтамасыз етпейді.',
    unverified: true,
    images: [],
    schematic: 'dot4479',
    sources: ['[5] Ericsson Radio Dot System', '[5] Indoor Radio Unit'],
  },
};

export const IRU_IMAGE: EquipmentImage = {
  src: './equipment/iru.jpg', caption: 'Ericsson Indoor Radio Unit (IRU)', source: 'Ericsson, ресми өнім беті',
  sourceUrl: 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/small-cells/indoor/indoor-radio-unit',
};

export interface ArchNode { id: string; label: string; what: string; purpose: string; functions: string; neighbors: string }

/** Логикалық архитектура түйіндері (ТЗ 3.2). Нақты кабель трассасы емес. */
export function archNodes(tech: 'LTE' | 'NR', kind: 'indoor' | 'outdoor'): ArchNode[] {
  const radio: ArchNode = kind === 'indoor'
    ? { id: 'dot', label: 'Radio Dot', what: 'Төбеге орнатылатын шағын ішкі радиотүйін.', purpose: 'Телефонмен эфир арқылы байланысу.', functions: 'Радиосигналды қабылдау/тарату, күшейту, жиілікті түрлендіру.', neighbors: 'Эфир арқылы UE-мен; кабель арқылы IRU-мен (деректер мен қуат).' }
    : { id: 'radio', label: tech === 'LTE' ? 'Radio 4464 + антенна' : 'AIR 3267', what: 'Мачтадағы сыртқы радиомодуль және антенна.', purpose: 'Кең аумақты бағытталған сектормен қамту.', functions: 'Радиожиілікті түрлендіру, күшейту, сәулені бағыттау.', neighbors: 'Эфир арқылы UE-мен; оптикалық талшық (CPRI/eCPRI) арқылы baseband-пен.' };
  const iru: ArchNode = { id: 'iru', label: 'IRU', what: 'Indoor Radio Unit — бірнеше Dot-ты біріктіретін ішкі радиоблок.', purpose: 'Dot-тарды baseband-ке қосу, оларға қуат беру.', functions: 'Сигналдарды жинау/тарату, бірнеше Dot-тан бір ұяшық құру мүмкіндігі.', neighbors: 'Төменде Radio Dot-тар; жоғарыда baseband (eNB/gNB).' };
  const bb: ArchNode = tech === 'LTE'
    ? { id: 'bb', label: 'eNB baseband', what: 'LTE базалық станциясының өңдеу блогы (eNodeB).', purpose: 'Радио ресурстарын басқару және пайдаланушылар трафигін өңдеу.', functions: 'Модуляция/кодтау, жоспарлау (scheduler), хэндовер, шифрлау.', neighbors: 'Радио жағынан IRU/радиомодуль; ядро жағынан EPC (S1 интерфейсі).' }
    : { id: 'bb', label: 'gNB (DU/CU)', what: '5G базалық станциясы: DU — жылдам өңдеу, CU — жоғары деңгейлі басқару.', purpose: 'NR радио ресурстарын басқару.', functions: 'Beamforming басқаруы, жоспарлау, хэндовер, шифрлау.', neighbors: 'Радио жағынан IRU/AIR; ядро жағынан 5GC (NG интерфейсі).' };
  return [
    { id: 'ue', label: 'UE', what: 'User Equipment — пайдаланушының телефоны немесе ноутбугы.', purpose: 'Желіге қосылу және деректер алмасу.', functions: 'Сигнал өлшеу (RSRP, SINR), ұяшық таңдау, деректер жіберу/қабылдау.', neighbors: 'Эфир арқылы ең жақсы ұяшықпен байланысады.' },
    radio,
    ...(kind === 'indoor' ? [iru] : []),
    bb,
    { id: 'tr', label: 'Көлік желісі', what: 'Базалық станцияны ядромен байланыстыратын талшықты немесе IP желі (backhaul).', purpose: 'Трафикті тасымалдау.', functions: 'Маршруттау, синхрондау, резервтеу.', neighbors: 'Базалық станция мен ядро арасында.' },
    tech === 'LTE'
      ? { id: 'core', label: 'EPC', what: 'Evolved Packet Core — 4G ядросы (MME, SGW, PGW).', purpose: 'Абоненттерді тіркеу, сессия және мобильділік.', functions: 'Аутентификация, IP мекенжай беру, трафикті интернетке шығару.', neighbors: 'eNB-мен S1 арқылы; интернетпен SGi арқылы.' }
      : { id: 'core', label: '5GC', what: '5G Core — қызметтерге негізделген 5G ядросы (AMF, SMF, UPF).', purpose: 'Тіркеу, сессиялар, желі кесінділері (slicing).', functions: 'Аутентификация, сессия басқару, UPF арқылы трафик.', neighbors: 'gNB-мен NG арқылы; интернетпен N6 арқылы. Шартты жорамал: SA (Standalone) режимі.' },
    { id: 'net', label: 'Интернет', what: 'Сыртқы деректер желісі.', purpose: 'Сайттар, бұлттық қызметтер, университет жүйелері.', functions: 'Мазмұн мен қызметтерді беру.', neighbors: 'Ядро желісі арқылы.' },
  ];
}

export const SOURCES: { id: string; text: string; url: string }[] = [
  { id: '1', text: 'ALT University, АҚ қызметі туралы есеп, 2025 ж. (оқу корпусының ауданы шамамен 27 530 м²)', url: 'https://alt.edu.kz/' },
  { id: '2', text: 'Қазақстан Үкіметі, 5G аукционының қорытындысы, 2022 ж. желтоқсан', url: 'https://www.gov.kz/org/maidd/press/news/details/481451' },
  { id: '3', text: 'Ericsson Radio 4464', url: 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/macro/remote-radio/radio-4464' },
  { id: '4', text: 'Ericsson AIR 3267', url: 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/macro/massive-mimo/air-3267' },
  { id: '5', text: 'Ericsson Radio Dot System; Indoor Radio Unit; Kathrein каталогы 2017 (80010682)', url: 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/small-cells/indoor/indoor-radio-unit' },
  { id: '6', text: 'ITU-R P.525-5, Calculation of free-space attenuation', url: 'https://www.itu.int/rec/R-REC-P.525-5-202411-I/en' },
  { id: '7', text: 'ITU-R P.1238 (баламалы ішкі модель)', url: 'https://www.itu.int/rec/R-REC-P.1238/en' },
  { id: '8', text: '3GPP TR 38.901 (антенна элементінің диаграмма пішіні)', url: 'https://www.3gpp.org/dynareport/38901.htm' },
  { id: '9', text: '3GPP TS 36.214 (LTE RSRP)', url: 'https://www.3gpp.org/dynareport/36214.htm' },
  { id: '10', text: '3GPP TS 38.215 (NR SS-RSRP)', url: 'https://www.3gpp.org/dynareport/38215.htm' },
  { id: '11', text: '3GPP TS 38.306 (максимал жылдамдық факторлары)', url: 'https://www.3gpp.org/dynareport/38306.htm' },
  { id: '12', text: '3GPP TS 36.101, TS 38.104, TS 38.211', url: 'https://www.3gpp.org/dynareport/38104.htm' },
  { id: 'img', text: 'Суреттер: Ericsson ресми өнім беттері (Radio 4464, AIR 3267, IRU); логотип: alt.edu.kz', url: 'https://www.ericsson.com/' },
];
