import { formatLocalizedDigits } from './i18nHelpers';

const CROP_TERMS = {
    // Cereals & Grains
    'wheat': { kn: 'ಗೋಧಿ', hi: 'गेहूँ' },
    'sharbati wheat': { kn: 'ಶರ್ಬತಿ ಗೋಧಿ', hi: 'शरबती गेहूँ' },
    'premium sharbati wheat': { kn: 'ಪ್ರೀಮಿಯಂ ಶರ್ಬತಿ ಗೋಧಿ', hi: 'प्रीमियम शरबती गेहूँ' },
    'khapli': { kn: 'ಖಾಪ್ಲಿ', hi: 'खपली' },
    'khapli wheat': { kn: 'ಖಾಪ್ಲಿ ಗೋಧಿ', hi: 'खपली गेहूँ' },
    'improved millet': { kn: 'ಸುಧಾರಿತ ಸಿರಿಧಾನ್ಯ', hi: 'उन्नत बाजरा' },
    'rice': { kn: 'ಅಕ್ಕಿ', hi: 'चावल' },
    'paddy': { kn: 'ಭತ್ತ', hi: 'धान' },
    'basmati': { kn: 'ಬಾಸ್ಮತಿ', hi: 'बासमती' },
    'basmati rice': { kn: 'ಬಾಸ್ಮತಿ ಅಕ್ಕಿ', hi: 'बासमती चावल' },
    'basmati rice (export grade)': { kn: 'ಬಾಸ್ಮತಿ ಅಕ್ಕಿ (ರಫ್ತು ದರ್ಜೆ)', hi: 'बासमती चावल (निर्यात ग्रेड)' },
    'export': { kn: 'ರಫ್ತು', hi: 'निर्यात' },
    'grade': { kn: 'ದರ್ಜೆ', hi: 'ग्रेड' },
    'sona masuri': { kn: 'ಸೋನಾ ಮಸೂರಿ', hi: 'सोना मंसूरी' },
    'samba mahsuri': { kn: 'ಸಾಂಬಾ ಮಹ್ಸೂರಿ', hi: 'सांबा महसूरी' },
    'maize': { kn: 'ಮೆಕ್ಕೆಜೋಳ', hi: 'मक्का' },
    'corn': { kn: 'ಮೆಕ್ಕೆಜೋಳ', hi: 'मक्का' },
    'sweet corn': { kn: 'ಸಿಹಿ ಜೋಳ', hi: 'स्वीट कॉर्न' },
    'millet': { kn: 'ಸಿರಿಧಾನ್ಯ', hi: 'बाजरा' },
    'millets': { kn: 'ಸಿರಿಧಾನ್ಯಗಳು', hi: 'मोटे अनाज' },
    'ragi': { kn: 'ರಾಗಿ', hi: 'रागी' },
    'finger millet': { kn: 'ರಾಗಿ', hi: 'रागी' },
    'jowar': { kn: 'ಜೋಳ', hi: 'ज्वार' },
    'sorghum': { kn: 'ಜೋಳ', hi: 'ज्वार' },
    'bajra': { kn: 'ಸಜ್ಜೆ', hi: 'बाजरा' },
    'pearl millet': { kn: 'ಸಜ್ಜೆ', hi: 'बाजरा' },
    'barley': { kn: 'ಬಾರ್ಲಿ', hi: 'जौ' },
    'oats': { kn: 'ಓಟ್ಸ್', hi: 'जई' },
    'grains': { kn: 'ಧಾನ್ಯಗಳು', hi: 'अनाज' },

    // Pulses & Oilseeds
    'pulses': { kn: 'ಬೇಳೆಕಾಳುಗಳು', hi: 'दालें' },
    'chickpea': { kn: 'ಕಡಲೆಕಾಳು', hi: 'चना' },
    'gram': { kn: 'ಕಡಲೆ', hi: 'चना' },
    'bengal gram': { kn: 'ಕಡಲೆ', hi: 'चना' },
    'green gram': { kn: 'ಹೆಸರು ಕಾಳು', hi: 'मूँग' },
    'moong': { kn: 'ಹೆಸರು ಕಾಳು', hi: 'मूँग' },
    'black gram': { kn: 'ಉದ್ದಿನ ಕಾಳು', hi: 'उड़द' },
    'urad': { kn: 'ಉದ್ದು', hi: 'उड़द' },
    'pigeon pea': { kn: 'ತೊಗರಿ ಬೇಳೆ', hi: 'अरहर (तूर)' },
    'toor dal': { kn: 'ತೊಗರಿ ಬೇಳೆ', hi: 'तूर दाल' },
    'lentil': { kn: 'ಮಸೂರ್ ಬೇಳೆ', hi: 'मसूर' },
    'lentils': { kn: 'ಬೇಳೆಗಳು', hi: 'दालें' },
    'soybean': { kn: 'ಸೋಯಾಬೀನ್', hi: 'सोयाबीन' },
    'soybeans': { kn: 'ಸೋಯಾಬೀನ್', hi: 'सोयाबीन' },
    'groundnut': { kn: 'ಕಡಲೆಕಾಯಿ (ಶೇಂಗಾ)', hi: 'मूँगफली' },
    'peanut': { kn: 'ಕಡಲೆಕಾಯಿ (ಶೇಂಗಾ)', hi: 'मूँगफली' },
    'sunflower': { kn: 'ಸೂರ್ಯಕಾಂತಿ', hi: 'सूरजमुखी' },
    'mustard': { kn: 'ಸಾಸಿವೆ', hi: 'सरसों' },
    'sesame': { kn: 'ಎಳ್ಳು', hi: 'तिल' },

    // Vegetables & Fruits
    'tomato': { kn: 'ಟೊಮೆಟೊ', hi: 'टमाटर' },
    'tomatoes': { kn: 'ಟೊಮೆಟೊ', hi: 'टमाटर' },
    'organic tomato': { kn: 'ಸಾವಯವ ಟೊಮೆಟೊ', hi: 'जैविक टमाटर' },
    'onion': { kn: 'ಈರುಳ್ಳಿ', hi: 'प्याज़' },
    'onions': { kn: 'ಈರುಳ್ಳಿ', hi: 'प्याज़' },
    'potato': { kn: 'ಆಲೂಗಡ್ಡೆ', hi: 'आलू' },
    'potatoes': { kn: 'ಆಲೂಗಡ್ಡೆ', hi: 'आलू' },
    'brinjal': { kn: 'ಬದನೆಕಾಯಿ', hi: 'बैंगन' },
    'eggplant': { kn: 'ಬದನೆಕಾಯಿ', hi: 'बैंगन' },
    'okra': { kn: 'ಬೆಂಡೆಕಾಯಿ', hi: 'भिंडी' },
    'ladyfinger': { kn: 'ಬೆಂಡೆಕಾಯಿ', hi: 'भिंडी' },
    'cabbage': { kn: 'ಎಲೆಕೋಸು', hi: 'पत्तागोभी' },
    'cauliflower': { kn: 'ಹೂಕೋಸು', hi: 'फूलगोभी' },
    'carrot': { kn: 'ಕ್ಯಾರೆಟ್', hi: 'गाजर' },
    'peas': { kn: 'ಬಟಾಣಿ', hi: 'मटर' },
    'spinach': { kn: 'ಪಾಲಕ್ ಸೊಪ್ಪು', hi: 'पालक' },
    'garlic': { kn: 'ಬೆಳ್ಳುಳ್ಳಿ', hi: 'लहसुन' },
    'ginger': { kn: 'ಶುಂಠಿ', hi: 'अदरक' },
    'chilli': { kn: 'ಮೆಣಸಿನಕಾಯಿ', hi: 'मिर्च' },
    'chili': { kn: 'ಮೆಣಸಿನಕಾಯಿ', hi: 'मिर्च' },
    'green chilli': { kn: 'ಹಸಿ ಮೆಣಸಿನಕಾಯಿ', hi: 'हरी मिर्च' },
    'red chilli': { kn: 'ಒಣ ಮೆಣಸಿನಕಾಯಿ', hi: 'लाल मिर्च' },
    'turmeric': { kn: 'ಅರಿಶಿನ', hi: 'हल्दी' },
    'cardamom': { kn: 'ಏಲಕ್ಕಿ', hi: 'इलायची' },
    'pepper': { kn: 'ಕಾಳುಮೆಣಸು', hi: 'काली मिर्च' },
    'black pepper': { kn: 'ಕಾಳುಮೆಣಸು', hi: 'काली मिर्च' },
    'mango': { kn: 'ಮಾವು', hi: 'आम' },
    'mangoes': { kn: 'ಮಾವು', hi: 'आम' },
    'banana': { kn: 'ಬಾಳೆಹಣ್ಣು', hi: 'केला' },
    'apple': { kn: 'ಸೇಬು', hi: 'सेब' },
    'apples': { kn: 'ಸೇಬು', hi: 'सेब' },
    'grape': { kn: 'ದ್ರಾಕ್ಷಿ', hi: 'अंगूर' },
    'grapes': { kn: 'ದ್ರಾಕ್ಷಿ', hi: 'अंगूर' },
    'pomegranate': { kn: 'ದಾಳಿಂಬೆ', hi: 'अनार' },
    'coconut': { kn: 'ತೆಂಗಿನಕಾಯಿ', hi: 'नारियल' },

    // Cash & Fiber Crops
    'cotton': { kn: 'ಹತ್ತಿ', hi: 'कपास' },
    'sugarcane': { kn: 'ಕಬ್ಬು', hi: 'गन्ना' },
    'jute': { kn: 'ಸೆಣಬು', hi: 'जूट' },
    'coffee': { kn: 'ಕಾಫಿ', hi: 'कॉफी' },
    'tea': { kn: 'ಚಹಾ', hi: 'चाय' },
    'arecanut': { kn: 'ಅಡಿಕೆ', hi: 'सुपारी' },
    'fresh produce': { kn: 'ತಾಜಾ ಉತ್ಪನ್ನ', hi: 'ताज़ा उपज' },

    // Varieties & Grades
    'standard': { kn: 'ಸಾಮಾನ್ಯ (ಸ್ಟ್ಯಾಂಡರ್ಡ್)', hi: 'मानक' },
    'premium': { kn: 'ಪ್ರೀಮಿಯಂ', hi: 'प्रीमियम' },
    'hybrid': { kn: 'ಹೈಬ್ರಿಡ್', hi: 'हाइब्रिड' },
    'organic': { kn: 'ಸಾವಯವ', hi: 'जैविक' },
    'export grade': { kn: 'ರಫ್ತು ದರ್ಜೆ', hi: 'निर्यात ग्रेड' }
};

const PLACE_TERMS = {
    // States & abbreviations
    'karnataka': { kn: 'ಕರ್ನಾಟಕ', hi: 'कर्नाटक' },
    'maharashtra': { kn: 'ಮಹಾರಾಷ್ಟ್ರ', hi: 'महाराष्ट्र' },
    'andhra pradesh': { kn: 'ಆಂಧ್ರ ಪ್ರದೇಶ', hi: 'आंध्र प्रदेश' },
    'tamil nadu': { kn: 'ತಮಿಳುನಾಡು', hi: 'तमिलनाडु' },
    'telangana': { kn: 'ತೆಲಂಗಾಣ', hi: 'तेलंगाना' },
    'kerala': { kn: 'ಕೇರಳ', hi: 'केरल' },
    'madhya pradesh': { kn: 'ಮಧ್ಯಪ್ರದೇಶ', hi: 'मध्य प्रदेश' },
    'uttar pradesh': { kn: 'ಉತ್ತರ ಪ್ರದೇಶ', hi: 'उत्तर प्रदेश' },
    'punjab': { kn: 'ಪಂಜಾಬ್', hi: 'पंजाब' },
    'haryana': { kn: 'ಹರಿಯಾಣ', hi: 'हरियाणा' },
    'rajasthan': { kn: 'ರಾಜಸ್ಥಾನ', hi: 'राजस्थान' },
    'gujarat': { kn: 'ಗುಜರಾತ್', hi: 'गुजरात' },
    'bihar': { kn: 'ಬಿಹಾರ', hi: 'बिहार' },
    'west bengal': { kn: 'ಪಶ್ಚಿಮ ಬಂಗಾಳ', hi: 'पश्चिम बंगाल' },
    'odisha': { kn: 'ಒಡಿಶಾ', hi: 'ओडिशा' },
    'india': { kn: 'ಭಾರತ', hi: 'भारत' },
    'ka': { kn: 'ಕರ್ನಾಟಕ', hi: 'कर्नाटक' },
    'mh': { kn: 'ಮಹಾರಾಷ್ಟ್ರ', hi: 'महाराष्ट्र' },
    'mp': { kn: 'ಮಧ್ಯಪ್ರದೇಶ', hi: 'मध्य प्रदेश' },
    'up': { kn: 'ಉತ್ತರ ಪ್ರದೇಶ', hi: 'उत्तर प्रदेश' },
    'hr': { kn: 'ಹರಿಯಾಣ', hi: 'हरियाणा' },
    'pb': { kn: 'ಪಂಜಾಬ್', hi: 'पंजाब' },
    'ap': { kn: 'ಆಂಧ್ರ ಪ್ರದೇಶ', hi: 'आंध्र प्रदेश' },
    'tn': { kn: 'ತಮಿಳುನಾಡು', hi: 'तमिलनाडु' },

    // Cities & Districts
    'bengaluru': { kn: 'ಬೆಂಗಳೂರು', hi: 'बेंगलुरु' },
    'bangalore': { kn: 'ಬೆಂಗಳೂರು', hi: 'बेंगलुरु' },
    'mysuru': { kn: 'ಮೈಸೂರು', hi: 'मैसूर' },
    'mysore': { kn: 'ಮೈಸೂರು', hi: 'मैसूर' },
    'mysore road': { kn: 'ಮೈಸೂರು ರಸ್ತೆ', hi: 'मैसूर रोड' },
    'mandya': { kn: 'ಮಂಡ್ಯ', hi: 'मंड्या' },
    'kolar': { kn: 'ಕೋಲಾರ', hi: 'कोलार' },
    'dharwad': { kn: 'ಧಾರವಾಡ', hi: 'धारवाड़' },
    'kalaburagi': { kn: 'ಕಲಬುರಗಿ', hi: 'कलबुरगी' },
    'gulbarga': { kn: 'ಕಲಬುರಗಿ', hi: 'कलबुरगी' },
    'davanagere': { kn: 'ದಾವಣಗೆರೆ', hi: 'दावणगेरे' },
    'hassan': { kn: 'ಹಾಸನ', hi: 'हासन' },
    'belagavi': { kn: 'ಬೆಳಗಾವಿ', hi: 'बेलगावी' },
    'belgaum': { kn: 'ಬೆಳಗಾವಿ', hi: 'बेलगावी' },
    'hubballi': { kn: 'ಹುಬ್ಬಳ್ಳಿ', hi: 'हुबली' },
    'hubli': { kn: 'ಹುಬ್ಬಳ್ಳಿ', hi: 'हुबली' },
    'tumakuru': { kn: 'ತುಮಕೂರು', hi: 'तुमकुरु' },
    'tumkur': { kn: 'ತುಮಕೂರು', hi: 'तुमकुरु' },
    'shivamogga': { kn: 'ಶಿವಮೊಗ್ಗ', hi: 'शिवमोग्गा' },
    'shimoga': { kn: 'ಶಿವಮೊಗ್ಗ', hi: 'शिवमोग्गा' },
    'raichur': { kn: 'ರಾಯಚೂರು', hi: 'रायचूर' },
    'ballari': { kn: 'ಬಳ್ಳಾರಿ', hi: 'बल्लारी' },
    'vijayapura': { kn: 'ವಿಜಯಪುರ', hi: 'विजयपुरा' },
    'chitradurga': { kn: 'ಚಿತ್ರದುರ್ಗ', hi: 'चित्रदुर्ग' },
    'chikkamagaluru': { kn: 'ಚಿಕ್ಕಮಗಳೂರು', hi: 'चिक्कमगलुरु' },
    'mangaluru': { kn: 'ಮಂಗಳೂರು', hi: 'मंगलुरु' },
    'udupi': { kn: 'ಉಡುಪಿ', hi: 'उडुपी' },
    'bidar': { kn: 'ಬೀದರ್', hi: 'बीदर' },
    'bagalkot': { kn: 'ಬಾಗಲಕೋಟೆ', hi: 'बागलकोट' },
    'haveri': { kn: 'ಹಾವೇರಿ', hi: 'हावेरी' },
    'gadag': { kn: 'ಗದಗ', hi: 'गदग' },
    'koppal': { kn: 'ಕೊಪ್ಪಳ', hi: 'कोप्पल' },
    'yadgir': { kn: 'ಯಾದಗಿರಿ', hi: 'यादगीर' },
    'chamarajanagar': { kn: 'ಚಾಮರಾಜನಗರ', hi: 'चामराजनगर' },
    'kodagu': { kn: 'ಕೊಡಗು', hi: 'कोडगु' },
    'nashik': { kn: 'ನಾಸಿಕ್', hi: 'नासिक' },
    'lasalgaon': { kn: 'ಲಾಸಲ್‌ಗಾಂವ್', hi: 'लासलगांव' },
    'pune': { kn: 'ಪುಣೆ', hi: 'पुणे' },
    'mumbai': { kn: 'ಮುಂಬೈ', hi: 'मुंबई' },
    'nagpur': { kn: 'ನಾಗ್ಪುರ', hi: 'नागपुर' },
    'kurnool': { kn: 'ಕರ್ನೂಲ್', hi: 'कुरनूल' },
    'guntur': { kn: 'ಗುಂಟೂರು', hi: 'गुंटूर' },
    'hyderabad': { kn: 'ಹೈದರಾಬಾದ್', hi: 'हैदराबाद' },
    'chennai': { kn: 'ಚೆನ್ನೈ', hi: 'चेन्नई' },
    'coimbatore': { kn: 'ಕೊಯಮತ್ತೂರು', hi: 'कोयंबटूर' },
    'karnal': { kn: 'ಕರ್ನಾಲ್', hi: 'करनाल' },
    'amritsar': { kn: 'ಅಮೃತಸರ', hi: 'अमृतसर' },
    'ludhiana': { kn: 'ಲುಧಿಯಾನಾ', hi: 'लुधियाना' },
    'agra': { kn: 'ಆಗ್ರಾ', hi: 'आगरा' },
    'indore': { kn: 'ಇಂದೋರ್', hi: 'इंदौर' },
    'vidisha': { kn: 'ವಿದಿಶಾ', hi: 'विदिशा' },
    'sehore': { kn: 'ಸೆಹೋರ್', hi: 'सीहोर' },
    'bhopal': { kn: 'ಭೋಪಾಲ್', hi: 'भोपाल' },
    'jaipur': { kn: 'ಜೈಪುರ', hi: 'जयपुर' },
    'delhi': { kn: 'ದೆಹಲಿ', hi: 'दिल्ली' },
    'new delhi': { kn: 'ನವದೆಹಲಿ', hi: 'नई दिल्ली' },

    // Address terms
    'jayanagar': { kn: 'ಜಯನಗರ', hi: 'जयनगर' },
    'btm layout': { kn: 'ಬಿಟಿಎಂ ಲೇಔಟ್', hi: 'बीटीएम लेआउट' },
    '1st main road': { kn: '1ನೇ ಮುಖ್ಯ ರಸ್ತೆ', hi: 'पहला मुख्य मार्ग' },
    'lake view road': { kn: 'ಲೇಕ್ ವ್ಯೂ ರಸ್ತೆ', hi: 'लेक व्यू रोड' },
    'market street': { kn: 'ಮಾರುಕಟ್ಟೆ ಬೀದಿ', hi: 'मार्केट स्ट्रीट' },
    'market road': { kn: 'ಮಾರುಕಟ್ಟೆ ರಸ್ತೆ', hi: 'मार्केट रोड' }
};

const PERSON_TERMS = {
    'ramesh gowda': { kn: 'ರಮೇಶ್ ಗೌಡ', hi: 'रमेश गौड़ा' },
    'suresh patil': { kn: 'ಸುರೇಶ್ ಪಾಟೀಲ್', hi: 'सुरेश पाटिल' },
    'manjunath': { kn: 'ಮಂಜುನಾಥ್', hi: 'मंजुनाथ' },
    'venkatesh': { kn: 'ವೆಂಕಟೇಶ್', hi: 'वेंकटेश' },
    'ravi kumar': { kn: 'ರವಿ ಕುಮಾರ್', hi: 'रवि कुमार' },
    'priya sharma': { kn: 'ಪ್ರಿಯಾ ಶರ್ಮಾ', hi: 'प्रिया शर्मा' },
    'mahesh reddy': { kn: 'ಮಹೇಶ್ ರೆಡ್ಡಿ', hi: 'महेश रेड्डी' },
    'anil gowda': { kn: 'ಅನಿಲ್ ಗೌಡ', hi: 'अनिल गौड़ा' },
    'anil kumar': { kn: 'ಅನಿಲ್ ಕುಮಾರ್', hi: 'अनिल कुमार' },
    'ramesh singh': { kn: 'ರಮೇಶ್ ಸಿಂಗ್', hi: 'रमेश सिंह' },
    'radhakrishna': { kn: 'ರಾಧಾಕೃಷ್ಣ', hi: 'राधाकृष्ण' },
    'radha krishna': { kn: 'ರಾಧಾಕೃಷ್ಣ', hi: 'राधाकृष्ण' },
    'dyutiii': { kn: 'ದ್ಯುತಿ', hi: 'द्युति' },
    'dyutii': { kn: 'ದ್ಯುತಿ', hi: 'द्युति' },
    'dyuti': { kn: 'ದ್ಯುತಿ', hi: 'द्युति' },
    'likitha': { kn: 'ಲಿಖಿತಾ', hi: 'लिखिता' },
    'verified farmer': { kn: 'ಪರಿಶೀಲಿಸಿದ ರೈತ', hi: 'सत्यापित किसान' },
    'farmer': { kn: 'ರೈತ', hi: 'किसान' },
    'buyer': { kn: 'ಖರೀದಿದಾರ', hi: 'खरीदार' },
    'ramesh': { kn: 'ರಮೇಶ್', hi: 'रमेश' },
    'suresh': { kn: 'ಸುರೇಶ್', hi: 'सुरेश' },
    'ravi': { kn: 'ರವಿ', hi: 'रवि' },
    'kumar': { kn: 'ಕುಮಾರ್', hi: 'कुमार' },
    'priya': { kn: 'ಪ್ರಿಯಾ', hi: 'प्रिया' },
    'sharma': { kn: 'ಶರ್ಮಾ', hi: 'शर्मा' },
    'mahesh': { kn: 'ಮಹೇಶ್', hi: 'महेश' },
    'reddy': { kn: 'ರೆಡ್ಡಿ', hi: 'रेड्डी' },
    'anil': { kn: 'ಅನಿಲ್', hi: 'अनिल' },
    'singh': { kn: 'ಸಿಂಗ್', hi: 'सिंह' },
    'gowda': { kn: 'ಗೌಡ', hi: 'गौड़ा' },
    'patil': { kn: 'ಪಾಟೀಲ್', hi: 'पाटिल' }
};

const SCRIPT_TABLES = {
    kn: {
        virama: '್',
        vowelsInd: { a: 'ಅ', aa: 'ಆ', i: 'ಇ', ee: 'ಈ', ii: 'ಈ', u: 'ಉ', oo: 'ಊ', uu: 'ಊ', e: 'ಎ', ae: 'ಏ', ai: 'ಐ', o: 'ಒ', au: 'ಔ', ou: 'ಔ' },
        vowelsMatra: { a: '', aa: 'ಾ', i: 'ಿ', ee: 'ೀ', ii: 'ೀ', u: 'ು', oo: 'ೂ', uu: 'ೂ', e: 'ೆ', ae: 'ೇ', ai: 'ೈ', o: 'ೊ', oo2: 'ೋ', au: 'ೌ', ou: 'ೌ' },
        consonants: {
            kh: 'ಖ', gh: 'ಘ', ng: 'ಙ', ch: 'ಚ', jh: 'ಝ', th: 'ಥ', dh: 'ಧ', ph: 'ಫ', bh: 'ಭ', sh: 'ಶ',
            k: 'ಕ', c: 'ಕ', q: 'ಕ', g: 'ಗ', j: 'ಜ', z: 'ಜ', t: 'ತ', d: 'ದ', n: 'ನ',
            p: 'ಪ', f: 'ಫ', b: 'ಬ', m: 'ಮ', y: 'ಯ', r: 'ರ', l: 'ಲ', v: 'ವ', w: 'ವ', s: 'ಸ', h: 'ಹ'
        },
        anusvara: 'ಂ'
    },
    hi: {
        virama: '्',
        vowelsInd: { a: 'अ', aa: 'आ', i: 'इ', ee: 'ई', ii: 'ई', u: 'उ', oo: 'ऊ', uu: 'ऊ', e: 'ए', ae: 'ऐ', ai: 'ऐ', o: 'ओ', au: 'औ', ou: 'औ' },
        vowelsMatra: { a: '', aa: 'ा', i: 'ि', ee: 'ी', ii: 'ी', u: 'ु', oo: 'ू', uu: 'ू', e: 'े', ae: 'ै', ai: 'ै', o: 'ो', au: 'ौ', ou: 'ौ' },
        consonants: {
            kh: 'ख', gh: 'घ', ng: 'ङ', ch: 'च', jh: 'झ', th: 'थ', dh: 'ध', ph: 'फ', bh: 'भ', sh: 'श',
            k: 'क', c: 'क', q: 'क', g: 'ग', j: 'ज', z: 'ज़', t: 'त', d: 'द', n: 'न',
            p: 'प', f: 'फ़', b: 'ब', m: 'म', y: 'य', r: 'र', l: 'ल', v: 'व', w: 'व', s: 'स', h: 'ह'
        },
        anusvara: 'ं'
    }
};

const VOWEL_DIGRAPHS = ['aa', 'ee', 'ii', 'oo', 'uu', 'ai', 'au', 'ou', 'ae'];
const CONSONANT_DIGRAPHS = ['kh', 'gh', 'ng', 'ch', 'jh', 'th', 'dh', 'ph', 'bh', 'sh'];

function hasNonAscii(str) {
    return /[^\x00-\x7F]/.test(str);
}

function isAcronymOrCode(word) {
    if (/^[0-9]+$/.test(word)) return true;
    if (/^(FC|ORD|CT|PAY|WHT|API|QR|PDF|CSV|NPK|BTM|HR|PB|MH|UP|MP|KA|TN|AP|HP|SC|ST|ID)$/i.test(word)) return true;
    return /^[A-Z]{2,5}$/.test(word);
}

export function transliterateWord(word, lang) {
    if (!word || !['kn', 'hi'].includes(lang) || hasNonAscii(word) || isAcronymOrCode(word)) {
        return word;
    }

    const table = SCRIPT_TABLES[lang];
    const lower = word.toLowerCase();
    let i = 0;
    let out = '';
    let prevWasConsonant = false;

    while (i < lower.length) {
        const two = lower.slice(i, i + 2);
        const one = lower[i];

        if (!/[a-z]/.test(one)) {
            if (prevWasConsonant) {
                out += table.virama;
                prevWasConsonant = false;
            }
            out += word[i];
            i += 1;
            continue;
        }

        if (VOWEL_DIGRAPHS.includes(two) || ['a', 'e', 'i', 'o', 'u'].includes(one)) {
            const vKey = VOWEL_DIGRAPHS.includes(two) ? two : one;
            if (prevWasConsonant) {
                out += table.vowelsMatra[vKey] ?? '';
            } else {
                out += table.vowelsInd[vKey] ?? one;
            }
            prevWasConsonant = false;
            i += vKey.length;
            continue;
        }

        if (two === 'ng' || two === 'nk') {
            if (prevWasConsonant) {
                out += table.anusvara;
                prevWasConsonant = false;
            } else {
                out += table.anusvara;
            }
            if (two === 'nk') {
                out += table.consonants.k;
                prevWasConsonant = true;
            } else {
                out += table.consonants.g;
                prevWasConsonant = true;
            }
            i += 2;
            continue;
        }

        if (one === 'x') {
            if (prevWasConsonant) out += table.virama;
            out += table.consonants.k + table.virama + table.consonants.s;
            prevWasConsonant = true;
            i += 1;
            continue;
        }

        const cKey = CONSONANT_DIGRAPHS.includes(two) ? two : one;
        const cChar = table.consonants[cKey];
        if (!cChar) {
            if (prevWasConsonant) {
                out += table.virama;
                prevWasConsonant = false;
            }
            out += word[i];
            i += 1;
            continue;
        }

        // Collapse doubled consonants (e.g., "tt" -> single consonant or geminate) cleanly
        if (prevWasConsonant) {
            out += table.virama;
        }
        out += cChar;
        prevWasConsonant = true;
        i += cKey.length;
    }

    if (prevWasConsonant) {
        // Kannada words generally preserve explicit halant on trailing consonants (e.g., ರಮೇಶ್)
        // Hindi words generally omit trailing halant (e.g., रमेश)
        if (lang === 'kn') {
            out += table.virama;
        }
    }

    return out;
}

function lookupPhrase(text, lang, dictionaries) {
    const exactKey = text.trim().toLowerCase();
    for (const dict of dictionaries) {
        if (dict[exactKey]?.[lang]) {
            return dict[exactKey][lang];
        }
    }

    const clean = text.replace(/^[("']+|[)"'.!?]+$/g, '');
    if (!clean) return null;
    const prefix = text.slice(0, text.indexOf(clean));
    const suffix = text.slice(text.indexOf(clean) + clean.length);
    const key = clean.toLowerCase();

    for (const dict of dictionaries) {
        if (dict[key]?.[lang]) {
            return `${prefix}${dict[key][lang]}${suffix}`;
        }
    }
    return null;
}

function translateWithDictionary(text, lang, dictionaries, transliterateFallback = true) {
    if (text === null || text === undefined) return text;
    const raw = String(text).trim();
    if (!raw || !['kn', 'hi'].includes(lang) || hasNonAscii(raw)) return text;

    const fullMatch = lookupPhrase(raw, lang, dictionaries);
    if (fullMatch) return fullMatch;

    // Split by major phrase separators first so multi-word names/places/crops match intact.
    const clauses = raw.split(/(\s*,\s*|\s*\/\s*|\s*·\s*|\s+-\s+)/);
    return clauses.map((clause) => {
        if (!clause || /^(\s*,\s*|\s*\/\s*|\s*·\s*|\s+-\s+)$/.test(clause)) return clause;

        const clauseMatch = lookupPhrase(clause, lang, dictionaries);
        if (clauseMatch) return clauseMatch;

        // Fall back to word-by-word lookup + phonetic transliteration.
        const words = clause.split(/(\s+)/);
        return words.map((seg) => {
            if (!seg || /^\s+$/.test(seg)) return seg;
            const wordMatch = lookupPhrase(seg, lang, dictionaries);
            if (wordMatch) return wordMatch;
            if (!transliterateFallback) return seg;

            const clean = seg.replace(/^[("']+|[)"'.!?]+$/g, '');
            const prefix = seg.slice(0, seg.indexOf(clean));
            const suffix = seg.slice(seg.indexOf(clean) + clean.length);
            return `${prefix}${transliterateWord(clean, lang)}${suffix}`;
        }).join('');
    }).join('');
}

export function translateCropName(name, lang) {
    return formatLocalizedDigits(translateWithDictionary(name, lang, [CROP_TERMS], true), lang);
}

export function translatePlaceName(place, lang) {
    return formatLocalizedDigits(translateWithDictionary(place, lang, [PLACE_TERMS], true), lang);
}

export function translatePersonName(name, lang) {
    return formatLocalizedDigits(translateWithDictionary(name, lang, [PERSON_TERMS], true), lang);
}

export function translateDynamicText(text, lang) {
    return formatLocalizedDigits(translateWithDictionary(text, lang, [CROP_TERMS, PLACE_TERMS, PERSON_TERMS], true), lang);
}
