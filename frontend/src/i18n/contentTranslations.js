const DAY_MAP = {
  mon: { en: 'Mon', kn: 'ಸೋಮ', hi: 'सोम', ta: 'திங்', te: 'సోమ', mr: 'सोम' },
  monday: { en: 'Monday', kn: 'ಸೋಮವಾರ', hi: 'सोमवार', ta: 'திங்கள்', te: 'సోమవారం', mr: 'सोमवार' },
  tue: { en: 'Tue', kn: 'ಮಂಗಳ', hi: 'मंगल', ta: 'செவ்', te: 'మంగళ', mr: 'मंगळ' },
  tuesday: { en: 'Tuesday', kn: 'ಮಂಗಳವಾರ', hi: 'मंगलवार', ta: 'செவ்வாய்', te: 'మంగళవారం', mr: 'मंगळवार' },
  wed: { en: 'Wed', kn: 'ಬುಧ', hi: 'बुध', ta: 'புத', te: 'బుధ', mr: 'बुध' },
  wednesday: { en: 'Wednesday', kn: 'ಬುಧವಾರ', hi: 'बुधवार', ta: 'புதன்', te: 'బుధవారం', mr: 'बुधवार' },
  thu: { en: 'Thu', kn: 'ಗುರು', hi: 'गुरु', ta: 'வியா', te: 'గురు', mr: 'गुरु' },
  thursday: { en: 'Thursday', kn: 'ಗುರುವಾರ', hi: 'गुरुवार', ta: 'வியாழன்', te: 'గురువారం', mr: 'गुरुवार' },
  fri: { en: 'Fri', kn: 'ಶುಕ್ರ', hi: 'शुक्र', ta: 'வெள்', te: 'శుక్ర', mr: 'शुक्र' },
  friday: { en: 'Friday', kn: 'ಶುಕ್ರವಾರ', hi: 'शुक्रवार', ta: 'வெள்ளி', te: 'శుక్రవారం', mr: 'शुक्रवार' },
  sat: { en: 'Sat', kn: 'ಶನಿ', hi: 'शनि', ta: 'சனி', te: 'శని', mr: 'शनि' },
  saturday: { en: 'Saturday', kn: 'ಶನಿವಾರ', hi: 'शनिवार', ta: 'சனி', te: 'శనివారం', mr: 'शनिवार' },
  sun: { en: 'Sun', kn: 'ಭಾನು', hi: 'रवि', ta: 'ஞாயி', te: 'ఆది', mr: 'रवि' },
  sunday: { en: 'Sunday', kn: 'ಭಾನುವಾರ', hi: 'रविवार', ta: 'ஞாயிறு', te: 'ఆదివారం', mr: 'रविवार' },
};

const SUBJECT_MAP = {
  'digital phone': { en: 'Digital Phone', kn: 'ಸ್ಮಾರ್ಟ್‌ಫೋನ್ ಮತ್ತು ಡಿಜಿಟಲ್', hi: 'स्मार्टफोन और डिजिटल', ta: 'ஸ்மார்ட்போன் & டிஜிட்டல்', te: 'స్మార్ట్‌ఫోన్ & డిజిటల్', mr: 'स्मार्टफोन आणि डिजिटल' },
  'smartphone & digital': { en: 'Smartphone & Digital', kn: 'ಸ್ಮಾರ್ಟ್‌ಫೋನ್ ಮತ್ತು ಡಿಜಿಟಲ್', hi: 'स्मार्टफोन और डिजिटल', ta: 'ஸ்மார்ட்போன் & டிஜிட்டல்', te: 'స్మార్ట్‌ఫోన్ & డిజిటల్', mr: 'स्मार्टफोन आणि डिजिटल' },
  digital: { en: 'Digital Phone', kn: 'ಸ್ಮಾರ್ಟ್‌ಫೋನ್ ಮತ್ತು ಡಿಜಿಟಲ್', hi: 'स्मार्टफोन और डिजिटल', ta: 'ஸ்மார்ட்போன் & டிஜிட்டல்', te: 'స్మార్ట్‌ఫోన్ & డిజిటల్', mr: 'स्मार्टफोन आणि डिजिटल' },
  digital_phone: { en: 'Digital Phone', kn: 'ಸ್ಮಾರ್ಟ್‌ಫೋನ್ ಮತ್ತು ಡಿಜಿಟಲ್', hi: 'स्मार्टफोन और डिजिटल', ta: 'ஸ்மார்ட்போன் & டிஜிட்டல்', te: 'స్మార్ట్‌ఫోన్ & డిజిటల్', mr: 'स्मार्टफोन आणि डिजिटल' },
  'reading writing': { en: 'Reading & Writing', kn: 'ಓದು ಮತ್ತು ಬರವಣಿಗೆ', hi: 'पढ़ना और लिखना', ta: 'படித்தல் & எழுதுதல்', te: 'చదవడం & రాయడం', mr: 'वाचन आणि लेखन' },
  'reading & writing': { en: 'Reading & Writing', kn: 'ಓದು ಮತ್ತು ಬರವಣಿಗೆ', hi: 'पढ़ना और लिखना', ta: 'படித்தல் & எழுதுதல்', te: 'చదవడం & రాయడం', mr: 'वाचन आणि लेखन' },
  reading_writing: { en: 'Reading & Writing', kn: 'ಓದು ಮತ್ತು ಬರವಣಿಗೆ', hi: 'पढ़ना और लिखना', ta: 'படித்தல் & எழுதுதல்', te: 'చదవడం & రాయడం', mr: 'वाचन आणि लेखन' },
  literacy: { en: 'Reading & Writing', kn: 'ಓದು ಮತ್ತು ಬರವಣಿಗೆ', hi: 'पढ़ना और लिखना', ta: 'படித்தல் & எழுதுதல்', te: 'చదవడం & రాయడం', mr: 'वाचन आणि लेखन' },
  numeracy: { en: 'Basic Maths & Money', kn: 'ಮೂಲ ಗಣಿತ ಮತ್ತು ಹಣ', hi: 'बुनियादी गणित और पैसा', ta: 'அடிப்படை கணிதம் & பணம்', te: 'ప్రాథమిక గణితం & డబ్బు', mr: 'मूलभूत गणित आणि पैसे' },
  'basic maths & money': { en: 'Basic Maths & Money', kn: 'ಮೂಲ ಗಣಿತ ಮತ್ತು ಹಣ', hi: 'बुनियादी गणित और पैसा', ta: 'அடிப்படை கணிதம் & பணம்', te: 'ప్రాథమిక గణితం & డబ్బు', mr: 'मूलभूत गणित आणि पैसे' },
  market: { en: 'Market & Shop', kn: 'ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಅಂಗಡಿ', hi: 'बाज़ार और दुकान', ta: 'சந்தை & கடை', te: 'మార్కెట్ & దుకాణం', mr: 'बाजार आणि दुकान' },
  family: { en: 'Home & Family', kn: 'ಮನೆ ಮತ್ತು ಕುಟುಂಬ', hi: 'घर और परिवार', ta: 'வீடு & குடும்பம்', te: 'ఇల్లు & కుటుంబం', mr: 'घर आणि कुटुंब' },
  work: { en: 'Farm & Daily Work', kn: 'ಕೃಷಿ ಮತ್ತು ದಿನಗೂಲಿ', hi: 'खेती और दैनिक काम', ta: 'விவசாயம் & வேலை', te: 'వ్యవసాయం & పని', mr: 'शेती आणि दैनंदिन काम' },
  health: { en: 'Health & Travel', kn: 'ಆರೋಗ್ಯ ಮತ್ತು ಪ್ರಯಾಣ', hi: 'स्वास्थ्य और यात्रा', ta: 'சுகாதாரம் & பயணம்', te: 'ఆరోగ్యం & ప్రయాణం', mr: 'आरोग्य आणि प्रवास' },
};

const SLOT_MAP = {
  morning: { en: 'MORNING', kn: 'ಬೆಳಿಗ್ಗೆ', hi: 'सुबह', ta: 'காலை', te: 'ఉదయం', mr: 'सकाळ' },
  afternoon: { en: 'AFTERNOON', kn: 'ಮಧ್ಯಾಹ್ನ', hi: 'दोपहर', ta: 'மதியம்', te: 'మధ్యాహ్నం', mr: 'दुपार' },
  evening: { en: 'EVENING', kn: 'ಸಂಜೆ', hi: 'शाम', ta: 'மாலை', te: 'సాయంత్రం', mr: 'संध्याकाळ' },
  'prerak synced': { en: 'Prerak Synced', kn: 'ಪ್ರೇರಕ್ ಸಿಂಕ್', hi: 'प्रेरक सिंक', ta: 'பிரேரக் ஒத்திசைவு', te: 'ప్రేరక్ సింక్', mr: 'प्रेरक सिंक' },
  mins: { en: 'mins', kn: 'ನಿಮಿಷಗಳು', hi: 'मिनट', ta: 'நிமிடங்கள்', te: 'నిమిషాలు', mr: 'मिनिटे' },
  'sessions / week': { en: 'Sessions / Week', kn: 'ತರಗತಿಗಳು / ವಾರ', hi: 'सत्र / सप्ताह', ta: 'வகுப்புகள் / வாரம்', te: 'సెషన్లు / వారం', mr: 'सत्रे / आठवडा' },
  'hrs/wk': { en: 'hrs/wk', kn: 'ಗಂಟೆ/ವಾರ', hi: 'घंटे/सप्ताह', ta: 'மணி/வாரம்', te: 'గం/వారం', mr: 'तास/आठवडा' },
};

const LESSON_MAP = {
  'world 1: sunny meadow': { en: 'World 1: Sunny Meadow', kn: 'ಲೋಕ 1: ಸನ್ನಿ ಮೆಡೋ', hi: 'दुनिया 1: धूप का मैदान', ta: 'உலகம் 1: பசுமை வெளி', te: 'లోకం 1: పచ్చని మైదానం', mr: 'जग १: हिरवेगार मैदान' },
  'world 2: local market': { en: 'World 2: Local Market', kn: 'ಲೋಕ 2: ಸ್ಥಳೀಯ ಮಾರುಕಟ್ಟೆ', hi: 'दुनिया 2: स्थानीय बाज़ार', ta: 'உலகம் 2: உள்ளூர் சந்தை', te: 'లోకం 2: స్థానిక మార్కెట్', mr: 'जग २: स्थानिक बाजार' },
  'world 3: town & bank': { en: 'World 3: Town & Bank', kn: 'ಲೋಕ 3: ಪಟ್ಟಣ ಮತ್ತು ಬ್ಯಾಂಕ್', hi: 'दुनिया 3: शहर और बैंक', ta: 'உலகம் 3: நகரம் & வங்கி', te: 'లోకం 3: పట్టణం & బ్యాంక్', mr: 'जग ३: शहर आणि बँक' },
  'world 4: starry summit': { en: 'World 4: Starry Summit', kn: 'ಲೋಕ 4: ನಕ್ಷತ್ರ ಶಿಖರ', hi: 'दुनिया 4: तारों की चोटी', ta: 'உலகம் 4: நட்சத்திர சிகரம்', te: 'లోకం 4: నక్షత్ర శిఖరం', mr: 'जग ४: चांदण्यांचे शिखर' },
  'upi qr verification & pin safety': {
    en: 'UPI QR Verification & PIN Safety',
    kn: 'UPI QR ಪರಿಶೀಲನೆ ಮತ್ತು PIN ಸುರಕ್ಷತೆ',
    hi: 'UPI QR सत्यापन और PIN सुरक्षा',
    ta: 'UPI QR சரிபார்ப்பு & PIN பாதுகாப்பு',
    te: 'UPI QR ధృవీకరణ & PIN భద్రత',
    mr: 'UPI QR पडताळणी आणि PIN सुरक्षा',
  },
  'spotting fake job & loan scams': {
    en: 'Spotting Fake Job & Loan Scams',
    kn: 'ನಕಲಿ ಉದ್ಯೋಗ ಮತ್ತು ಸಾಲ ವಂಚನೆಗಳನ್ನು ಗುರುತಿಸುವುದು',
    hi: 'नकली नौकरी और लोन घोटालों की पहचान',
    ta: 'போலி வேலை & கடன் மோசடிகளைக் கண்டறிதல்',
    te: 'నకిలీ ఉద్యోగ & లోన్ మోసాలను గుర్తించడం',
    mr: 'बनावट नोकरी आणि कर्ज फसवणूक ओळखणे',
  },
  'strong pin, password & otp hygiene': {
    en: 'Strong PIN, Password & OTP Hygiene',
    kn: 'ಬಲವಾದ PIN, ಪಾಸ್‌ವರ್ಡ್ ಮತ್ತು OTP ಸುರಕ್ಷತೆ',
    hi: 'मजबूत PIN, पासवर्ड और OTP सुरक्षा',
    ta: 'வலுவான PIN, கடவுச்சொல் & OTP பாதுகாப்பு',
    te: 'బలమైన PIN, పాస్‌వర్డ్ & OTP భద్రత',
    mr: 'मजबूत PIN, पासवर्ड आणि OTP सुरक्षा',
  },
};

export function translateDay(dayStr, lang = 'en') {
  if (!dayStr) return '';
  const key = String(dayStr).trim().toLowerCase();
  return DAY_MAP[key]?.[lang] || DAY_MAP[key]?.en || String(dayStr);
}

export function translateSubject(subjectStr, lang = 'en') {
  if (!subjectStr) return '';
  const key = String(subjectStr).trim().toLowerCase();
  return SUBJECT_MAP[key]?.[lang] || SUBJECT_MAP[key]?.en || String(subjectStr);
}

export function translateTimeSlot(slotStr, lang = 'en') {
  if (!slotStr) return '';
  const key = String(slotStr).trim().toLowerCase();
  return SLOT_MAP[key]?.[lang] || SLOT_MAP[key]?.en || String(slotStr);
}

export function translateChapterOrLesson(textOrObj, lang = 'en') {
  if (!textOrObj) return '';
  if (typeof textOrObj === 'object') {
    return textOrObj[lang] || textOrObj.en || '';
  }
  const key = String(textOrObj).trim().toLowerCase();
  return LESSON_MAP[key]?.[lang] || LESSON_MAP[key]?.en || String(textOrObj);
}
