// Жабдық каталогы (ТЗ 3). Модель коэффициенттері defaultScenario.json профильдерінде.
import type { ProfileId } from '../model/types';

export interface EquipmentInfo {
  radio: string;
  antenna: string;
  paths: string;
  passport: string;
  maxPower_W: number; // рұқсат етілген модельдік шек
  maxPowerNote: string;
  duplex: string;
  band: string;
  why: string;
  alternative: string;
  unverified: boolean;
  sources: string[];
}

export const EQUIPMENT: Record<ProfileId, EquipmentInfo> = {
  'LTE-out': {
    radio: 'Ericsson Radio 4464',
    antenna: 'Kathrein 80010682',
    paths: '4T4R',
    passport: 'B3 конфигурациясы 4×100 Вт дейін (өндіруші). Kathrein 80010682: 4 порт, 1695–2690 МГц (кейінгі парақтарда 1710–2690), номиналы 16,5 dBi, көлденең сәуле 65°, электрлік еңкею 0–12°, 7-16 қосқыштары.',
    maxPower_W: 400,
    maxPowerNote: 'B3 үшін 4×100 Вт — барлық диапазондардың қосынды қуаты емес.',
    duplex: 'FDD',
    band: 'B3: DL 1840–1860 МГц, UL 1745–1765 МГц (мысал)',
    why: 'B3 диапазоны, төрт тракт, қуатты реттеу, қажетті блоктарға бағытталған қамту және қажетсіз бағытқа аз сәулелену.',
    alternative: 'Барлық бағытты антенна бағытты басқару мүмкіндігі нашар; қарапайым 2T2R аз жүктемеде жеткілікті болуы мүмкін, бірақ икемділігі төмен.',
    unverified: false,
    sources: ['[3] Ericsson Radio 4464', '[5] Kathrein каталогы 2017'],
  },
  'NR-out': {
    radio: 'Ericsson AIR 3267',
    antenna: 'кіріктірілген белсенді антенна',
    paths: '32T32R',
    passport: '3400–4100 МГц, 128 элемент, 240 Вт. 32 тракт бір пайдаланушыға 32 ағын дегенді білдірмейді; төлқұжаттағы максимал RF-қуат бір RE-нің EIRP мәніне тең емес.',
    maxPower_W: 240,
    maxPowerNote: 'Төлқұжат бойынша 240 Вт.',
    duplex: 'TDD',
    band: 'n78: 3600–3700 МГц (мысал)',
    why: 'n78, кең жолақ, тығыз аудитория үшін Massive MIMO және beamforming, кіріктірілген белсенді антенна.',
    alternative: 'Пассивті антенна немесе қарапайым MIMO арзанырақ болуы мүмкін, бірақ жоғары жүктемеде икемділігі аз; өлшеусіз сандық артықшылық айтылмайды.',
    unverified: false,
    sources: ['[4] Ericsson AIR 3267'],
  },
  'LTE-in': {
    radio: 'Ericsson Radio Dot 4442 (B3/B7 нұсқасы)',
    antenna: 'кіріктірілген',
    paths: '2T2R (SKU тексеріледі)',
    passport: 'B3 кандидаты, бұрын талқыланған деректер бойынша 2×17 дБм; төлқұжат қажет.',
    maxPower_W: 0.1,
    maxPowerNote: 'Тексерілмеген ішкі жабдық: модельдік шек 0…P0.',
    duplex: 'FDD',
    band: 'B3: DL 1840–1860 МГц',
    why: 'Қабаттар мен жертөлелерді жергілікті LTE-мен қамту, аз қуат, көп жабын арқылы өтудің қажеті жоқ.',
    alternative: 'Тек сыртқы LTE терең қамтуға немесе жеткілікті сыйымдылыққа кепілдік бермейді.',
    unverified: true,
    sources: ['[5] Ericsson Radio Dot System', '[5] Indoor Radio Unit'],
  },
  'NR-in': {
    radio: 'Ericsson Radio Dot 4479 (B78L кандидаты)',
    antenna: 'кіріктірілген',
    paths: '4T4R (SKU тексеріледі)',
    passport: 'Кандидат 4×250 мВт; төлқұжат пен 3600–3700 МГц үйлесімділігі расталуы керек.',
    maxPower_W: 1,
    maxPowerNote: 'Тексерілмеген ішкі жабдық: модельдік шек 0…P0.',
    duplex: 'TDD',
    band: 'n78: 3600–3700 МГц',
    why: 'Студенттер көп жиналатын жерлерде жергілікті NR, таңдалған жолақтың жоғары сыйымдылығы.',
    alternative: 'Сыртқы n78 жабындар арқылы нашар өтеді; тек Wi-Fi таңдалған мобильді радиоинтерфейсті қамтамасыз етпейді.',
    unverified: true,
    sources: ['[5] Ericsson Radio Dot System', '[5] Indoor Radio Unit'],
  },
};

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
];
