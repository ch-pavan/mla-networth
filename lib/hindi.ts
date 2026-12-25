import spellings from "../data/hi/names.json";
import states from "../data/hi/states.json";
import { formatRupees, type MoneyValue } from "./format-money";
import { seatName, type HouseSegment } from "./profiles";

const names: Record<string, string> = spellings.names;
const seats: Record<string, string> = spellings.seats;
const unchecked = new Set<string>(spellings.unchecked);

export const HINDI_STATES: Record<string, string> = states;

export const HINDI_HOUSES: Record<HouseSegment, { member: string; members: string }> = {
  mla: { member: "विधायक", members: "विधायकों" },
  "lok-sabha": { member: "लोकसभा सांसद", members: "लोकसभा सांसदों" },
  "rajya-sabha": { member: "राज्यसभा सांसद", members: "राज्यसभा सांसदों" },
};

const PARTIES: Record<string, string> = {
  AAP: "आम आदमी पार्टी",
  "AJSU Party": "आजसू पार्टी",
  "Aazad Samaj Party (Kanshi Ram)": "आजाद समाज पार्टी (कांशीराम)",
  "All India Majlis-E- Ittehadul Muslimeen": "एआईएमआईएम",
  "Apna Dal (Soneylal)": "अपना दल (सोनेलाल)",
  BJP: "भाजपा",
  BSP: "बसपा",
  "Bharat Adivasi Party": "भारत आदिवासी पार्टी",
  "CPI(M)": "माकपा",
  "CPI(ML)(L)": "भाकपा (माले) लिबरेशन",
  "Gondvana Gantantra Party": "गोंडवाना गणतंत्र पार्टी",
  "Hindustani Awam Morcha (Secular)": "हिंदुस्तानी आवाम मोर्चा (सेक्युलर)",
  INC: "कांग्रेस",
  IND: "निर्दलीय",
  INLD: "इनेलो",
  "Indian Inclusive Party": "इंडियन इंक्लूसिव पार्टी",
  "JD(U)": "जदयू",
  JMM: "झामुमो",
  "Jan Suraaj Party": "जन सुराज पार्टी",
  "Jansatta Dal Loktantrik": "जनसत्ता दल लोकतांत्रिक",
  "Jharkhand Loktantrik Krantikari Morcha": "झारखंड लोकतांत्रिक क्रांतिकारी मोर्चा",
  "Lok Janshakti Party (Ram Vilas)": "लोजपा (रामविलास)",
  "Lok Janshakti Party(Ram Vilas)": "लोजपा (रामविलास)",
  "Nirbal Indian Shoshit Hamara Aam Dal": "निषाद पार्टी",
  RJD: "राजद",
  RLD: "रालोद",
  "Rashtriya Lok Dal": "रालोद",
  "Rashtriya Lok Morcha": "राष्ट्रीय लोक मोर्चा",
  "Rashtriya Loktantrik Party": "राष्ट्रीय लोकतांत्रिक पार्टी",
  SP: "सपा",
  "Shiv Sena": "शिवसेना",
  "Suheldev Bharatiya Samaj Party": "सुभासपा",
};

const EDUCATION: Record<string, string> = {
  "5th": "5वीं पास",
  "8th": "8वीं पास",
  "10th": "10वीं पास",
  "12th": "12वीं पास",
  Diploma: "डिप्लोमा",
  Doctorate: "डॉक्टरेट",
  Graduate: "स्नातक",
  "Graduate Professional": "व्यावसायिक स्नातक",
  Literate: "साक्षर",
  Others: "अन्य",
  "Post Graduate": "स्नातकोत्तर",
};

export const NOT_LISTED = "दर्ज नहीं";

/** Falls back to the English name until scripts/build-hindi-names.py has been run for a new member. */
export const hindiName = (name: string) => names[name] ?? name;
/** Only pages with a spelling from a public source are offered to search engines. */
export const isNameChecked = (name: string) => name in names && !unchecked.has(name);
export const hindiSeat = (seat: string) => seats[seat] ?? seatName(seat);
export const hindiParty = (party: string) => PARTIES[party] ?? party;
export const hindiEducation = (value: string | null) => EDUCATION[value?.replace(/ Pass$/, "") ?? ""] ?? NOT_LISTED;

export function hindiMoney(rupees: MoneyValue): string {
  return formatRupees(rupees, NOT_LISTED).replace("Lakh Cr", "लाख करोड़").replace(/ Cr$/, " करोड़").replace(/ L$/, " लाख");
}

/** The two addresses of a page, so Google can show the one in the searcher's language. */
export function languageLinks(path: string) {
  return { "en-IN": path, hi: path === "/" ? "/hi" : `/hi${path}`, "x-default": path };
}
