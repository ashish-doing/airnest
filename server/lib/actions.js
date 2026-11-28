'use strict';
/**
 * Text catalogue for rule-engine actions (English + Hindi). Placeholders: {window} {km} {co2}.
 * Other languages are produced by the LLM; if it is unavailable they fall back to English.
 */
const CATALOGUE = {
  n95_mask: {
    en: ['Wear a well-fitted N95 / FFP2 mask whenever you step outside', 'Cloth and surgical masks stop very little fine PM2.5. A snug N95 filters at least 95% of particles, so it directly cuts what reaches your lungs.'],
    hi: ['बाहर निकलते समय अच्छी तरह फिट होने वाला N95 / FFP2 मास्क पहनें', 'कपड़े या सर्जिकल मास्क महीन PM2.5 को बहुत कम रोकते हैं। कसकर फिट N95 कम से कम 95% कणों को छानता है, इसलिए फेफड़ों तक पहुँचने वाली हवा सीधे घटती है।'],
  },
  time_outings: {
    en: ['Run errands and walks in the cleaner window ({window})', 'Pollution rises and falls through the day. Moving trips to the cleaner hours lowers your exposure without changing what you do.'],
    hi: ['काम और सैर साफ़ समय ({window}) में करें', 'प्रदूषण दिन भर घटता-बढ़ता है। यात्राओं को साफ़ घंटों में ले जाने से आपका जोखिम घटता है, बिना कुछ बदले।'],
  },
  indoor_workout: {
    en: ['Move workouts indoors, or skip intense exercise today', 'Hard breathing pulls much more polluted air deep into your lungs. A gentle indoor session keeps the benefit without the exposure.'],
    hi: ['कसरत घर के अंदर करें, या आज तेज़ व्यायाम छोड़ दें', 'तेज़ साँस लेने पर बहुत ज़्यादा प्रदूषित हवा फेफड़ों में गहराई तक जाती है। हल्की इनडोर कसरत से फ़ायदा मिलता है और जोखिम नहीं।'],
  },
  kids_indoors: {
    en: ['Keep children’s play indoors and skip outdoor sports or assemblies if you can', 'Children breathe faster for their size and their lungs are still developing, so they take in more pollution per kilo than adults.'],
    hi: ['बच्चों का खेल घर के अंदर रखें और हो सके तो बाहरी खेल या असेंबली छोड़ें', 'बच्चे अपने आकार के हिसाब से तेज़ साँस लेते हैं और उनके फेफड़े विकसित हो रहे होते हैं, इसलिए वे बड़ों से ज़्यादा प्रदूषण सोखते हैं।'],
  },
  care_for_sensitive: {
    en: ['Keep prescribed inhalers or medicines handy, avoid early-morning walks, and call a doctor if breathing feels tight', 'People with asthma, heart or lung conditions and older adults react at lower pollution levels. Winter mornings are often the worst because cold air traps pollutants near the ground.'],
    hi: ['डॉक्टर द्वारा बताई दवाएँ या इन्हेलर पास रखें, सुबह-सुबह की सैर टालें, और साँस भारी लगे तो डॉक्टर को दिखाएँ', 'अस्थमा, हृदय या फेफड़ों की समस्या वाले और बुज़ुर्ग कम प्रदूषण में भी असर महसूस करते हैं। सर्दियों की सुबह अक्सर सबसे खराब होती है क्योंकि ठंडी हवा प्रदूषकों को ज़मीन के पास रोक लेती है।'],
  },
  smooth_commute: {
    en: ['Avoid peak-hour jams and keep your car’s air on recirculate', 'In-cabin air is dirtiest in slow traffic. Recirculation and off-peak timing reduce how much exhaust you breathe.'],
    hi: ['भीड़ वाले समय से बचें और कार में एयर रीसर्कुलेट मोड रखें', 'धीमे ट्रैफ़िक में कार के अंदर की हवा सबसे खराब होती है। रीसर्कुलेट और भीड़ से बाहर का समय धुएँ का असर घटाते हैं।'],
  },
  no_burning: {
    en: ['Never burn waste, leaves or wood, and report open burning near you', 'Open burning is a major local source of winter PM2.5. Stopping it on your street clears the air for the whole neighbourhood.'],
    hi: ['कचरा, पत्ते या लकड़ी न जलाएँ, और आसपास खुले में जलाने की सूचना दें', 'खुले में जलाना सर्दियों में PM2.5 का बड़ा स्थानीय स्रोत है। अपनी गली में इसे रोकने से पूरे मोहल्ले की हवा साफ़ होती है।'],
  },
  run_purifier: {
    en: ['Run your purifier in one closed room (bedroom first) and check the filter', 'A HEPA purifier in a closed room can cut indoor PM2.5 sharply. A clogged filter does almost nothing, so check it.'],
    hi: ['प्यूरीफ़ायर को एक बंद कमरे (पहले बेडरूम) में चलाएँ और फ़िल्टर जाँचें', 'बंद कमरे में HEPA प्यूरीफ़ायर घर के अंदर PM2.5 काफ़ी घटा सकता है। जाम फ़िल्टर लगभग कुछ नहीं करता, इसलिए उसे जाँचें।'],
  },
  diy_purifier: {
    en: ['Build a Corsi-Rosenthal box: a box fan with four MERV-13 filters', 'This low-cost DIY air cleaner has been shown in tests to remove fine particles effectively, a practical option if you cannot buy a purifier.'],
    hi: ['कॉर्सी-रोज़ेंथल बॉक्स बनाएँ: एक बॉक्स फ़ैन और चार MERV-13 फ़िल्टर', 'यह सस्ता घरेलू एयर क्लीनर परीक्षणों में महीन कणों को असरदार ढंग से हटाता पाया गया है, प्यूरीफ़ायर न खरीद पाने पर अच्छा विकल्प।'],
  },
  seal_ventilate: {
    en: ['Keep windows shut in the worst hours, seal gaps, and air the house briefly in the cleaner window {window}', 'Outdoor particles leak in through gaps. A short airing at the cleanest time refreshes the room without inviting the worst air.'],
    hi: ['सबसे खराब घंटों में खिड़कियाँ बंद रखें, दरारें बंद करें, और साफ़ समय {window} में थोड़ी देर हवा आने दें', 'बाहर के कण दरारों से अंदर आ जाते हैं। सबसे साफ़ समय में थोड़ी देर हवा आने देने से सबसे खराब हवा अंदर नहीं आती।'],
  },
  damp_mop: {
    en: ['Damp-mop and wipe surfaces instead of dry sweeping', 'Dry sweeping throws settled dust back into the air you breathe. A damp cloth keeps it on the cloth.'],
    hi: ['सूखी झाड़ू की जगह गीले पोछे से सफ़ाई करें', 'सूखी झाड़ू बैठी हुई धूल को फिर हवा में उड़ा देती है। गीला कपड़ा उसे अपने साथ पकड़ लेता है।'],
  },
  kitchen_ventilation: {
    en: ['Use the chimney or exhaust fan while cooking and keep the kitchen door shut', 'Gas cooking releases fine particles and nitrogen dioxide indoors. Venting at the source keeps it out of living areas.'],
    hi: ['खाना बनाते समय चिमनी या एग्ज़ॉस्ट फ़ैन चलाएँ और रसोई का दरवाज़ा बंद रखें', 'गैस पर खाना पकाने से घर में महीन कण और नाइट्रोजन डाइऑक्साइड निकलते हैं। स्रोत पर ही बाहर निकालने से रहने के हिस्सों में नहीं फैलते।'],
  },
  biomass_cooking: {
    en: ['Cook only with good ventilation and keep children away from the smoke', 'Wood and dung smoke is one of the largest indoor sources of PM2.5 in homes that use it, far above most outdoor levels.'],
    hi: ['अच्छे हवादार स्थान पर ही खाना पकाएँ और बच्चों को धुएँ से दूर रखें', 'जिन घरों में लकड़ी या उपले जलते हैं वहाँ उनका धुआँ घर के अंदर PM2.5 का सबसे बड़ा स्रोत है, अक्सर बाहर के स्तर से कहीं ज़्यादा।'],
  },
  no_smoke_sources: {
    en: ['Skip incense, mosquito coils and candles on high-smog days', 'They release fine particles indoors, adding to what already leaks in from outside.'],
    hi: ['ज़्यादा स्मॉग वाले दिनों में अगरबत्ती, मच्छर कॉइल और मोमबत्ती से बचें', 'ये घर के अंदर महीन कण छोड़ते हैं, जो पहले से बाहर से आ रहे कणों में जुड़ जाते हैं।'],
  },
  plants_myth: {
    en: ['Don’t rely on houseplants to clean the air', 'Plants are lovely, but at home scale they remove very little. Source control and filtering work far better.'],
    hi: ['हवा साफ़ करने के लिए सिर्फ़ गमलों के पौधों पर निर्भर न रहें', 'पौधे अच्छे लगते हैं, पर घर के स्तर पर वे बहुत कम प्रदूषण हटाते हैं। स्रोत रोकना और फ़िल्टर करना कहीं बेहतर है।'],
  },
  metro_bus: {
    en: ['Take the metro or bus a few days a week', 'On your {km} km commute, switching to the metro saves roughly {co2} kg of CO₂ a month (estimate), and fewer vehicles on the road means less tailpipe pollution locally.'],
    hi: ['हफ़्ते में कुछ दिन मेट्रो या बस लें', 'आपके {km} किमी के सफ़र में मेट्रो अपनाने से हर महीने लगभग {co2} किग्रा CO₂ बचती है (अनुमान), और सड़क पर कम गाड़ियों से स्थानीय धुआँ भी घटता है।'],
  },
  carpool: {
    en: ['Carpool with two or more colleagues or neighbours', 'Sharing a car three ways cuts your share of emissions by about two thirds, roughly {co2} kg CO₂ a month on a {km} km commute (estimate).'],
    hi: ['दो या ज़्यादा सहकर्मियों या पड़ोसियों के साथ कारपूल करें', 'तीन लोगों के बीच कार साझा करने से आपके हिस्से का उत्सर्जन लगभग दो-तिहाई घटता है, {km} किमी के सफ़र पर करीब {co2} किग्रा CO₂ प्रति माह (अनुमान)।'],
  },
  vehicle_care: {
    en: ['Keep your PUC certificate valid, service the engine, and switch off at red lights', 'Poorly tuned engines and idling emit far more pollutants per kilometre than a well-maintained vehicle.'],
    hi: ['PUC प्रमाणपत्र वैध रखें, इंजन की सर्विस कराएँ, और लाल बत्ती पर इंजन बंद करें', 'खराब ट्यून इंजन और इंजन चालू छोड़ना, अच्छी तरह मेंटेन गाड़ी की तुलना में प्रति किलोमीटर कहीं ज़्यादा प्रदूषक छोड़ते हैं।'],
  },
  clean_cooking: {
    en: ['Move towards PNG or an induction hob', 'Piped gas burns far cleaner than wood, coal or dung, and induction produces no combustion emissions at home at all.'],
    hi: ['PNG या इंडक्शन चूल्हे की ओर बढ़ें', 'पाइप्ड गैस लकड़ी, कोयले या उपलों से कहीं साफ़ जलती है, और इंडक्शन घर में कोई दहन उत्सर्जन नहीं करता।'],
  },
  community_action: {
    en: ['Join or start a nest in your society to report burning and dust and plan clean-air drives', 'Collective action works where individuals can’t: stopping waste burning, controlling construction dust, and organising carpools.'],
    hi: ['अपनी सोसाइटी में नेस्ट से जुड़ें या शुरू करें, जलाने और धूल की रिपोर्ट करें और स्वच्छ-हवा अभियान चलाएँ', 'सामूहिक कदम वहाँ काम करते हैं जहाँ अकेले नहीं: कचरा जलाना रोकना, निर्माण की धूल पर नियंत्रण, और कारपूल बनाना।'],
  },
};

const HEADLINES = {
  low: { en: ['Air is fine today', 'Enjoy the outdoors. Keep up the good habits so it stays that way.'], hi: ['आज हवा ठीक है', 'बाहर का आनंद लें। अच्छी आदतें जारी रखें ताकि हवा ऐसी ही रहे।'] },
  moderate: { en: ['Air is mildly polluted', 'Most people are fine, but sensitive family members should take it easier outdoors.'], hi: ['हवा थोड़ी प्रदूषित है', 'ज़्यादातर लोग ठीक रहेंगे, पर संवेदनशील सदस्य बाहर कम रहें।'] },
  high: { en: ['Air is unhealthy today', 'Cut outdoor time, protect your lungs outside, and keep the indoor air clean.'], hi: ['आज हवा अस्वस्थ है', 'बाहर का समय घटाएँ, बाहर फेफड़ों की सुरक्षा करें, और घर की हवा साफ़ रखें।'] },
  severe: { en: ['Air is severely polluted', 'Stay indoors where you can, wear an N95 if you must go out, and run clean-air measures at home.'], hi: ['हवा बहुत गंभीर रूप से प्रदूषित है', 'जहाँ हो सके घर में रहें, बाहर जाना ज़रूरी हो तो N95 पहनें, और घर में स्वच्छ-हवा के उपाय चलाएँ।'] },
};

const fill = (text, params) => text.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : ''));
const pick = (entry, lang) => entry[lang] || entry.en;

/** Resolve a selected action into display text for the requested language. */
function renderAction(action, lang) {
  const [title, why] = pick(CATALOGUE[action.id], lang);
  return {
    id: action.id,
    impact: action.impact,
    title: fill(title, action.params).replace(/\s+\(\)|\s+\)/g, '').trim(),
    why: fill(why, action.params),
  };
}

function renderHeadline(risk, lang) {
  const [headline, summary] = pick(HEADLINES[risk], lang);
  return { headline, summary };
}

module.exports = { CATALOGUE, HEADLINES, renderAction, renderHeadline };
