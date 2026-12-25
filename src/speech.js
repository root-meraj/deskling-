// Turns a chat reply into short parts that a voice can read well: which language, which words, how long to pause.
// Pure text work: no files, no network. src/voice.mjs speaks the result.

const TINY = { hi: 'Hindi', te: 'Telugu', ta: 'Tamil', kn: 'Kannada', ml: 'Malayalam', bn: 'Bengali', mr: 'Marathi', gu: 'Gujarati', pa: 'Punjabi', as: 'Assamese', or: 'Odia' };
const SUPER = { es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', ar: 'Arabic', ja: 'Japanese', ko: 'Korean', ru: 'Russian', id: 'Indonesian', tr: 'Turkish', vi: 'Vietnamese', nl: 'Dutch', pl: 'Polish', uk: 'Ukrainian', sv: 'Swedish', da: 'Danish', fi: 'Finnish', el: 'Greek', cs: 'Czech', hu: 'Hungarian', ro: 'Romanian', bg: 'Bulgarian', hr: 'Croatian', sk: 'Slovak', sl: 'Slovenian', lt: 'Lithuanian', lv: 'Latvian', et: 'Estonian' };
/** Every language, the kind of voice it has, and the megabytes its first use downloads. No engine means no good free voice was found: use a Windows voice or stay silent. */
export const LANGUAGES = {
  en: { name: 'English (Indian)', engine: 'tiny', mb: 37 },
  ...Object.fromEntries(Object.entries(TINY).map(([k, name]) => [k, { name, engine: 'tiny', mb: 37 }])), // plus 54 MB once, shared
  ...Object.fromEntries(Object.entries(SUPER).map(([k, name]) => [k, { name, engine: 'super', mb: 145 }])), // one download for all of them
  zh: { name: 'Chinese', engine: null }, ur: { name: 'Urdu', engine: null }, fa: { name: 'Persian', engine: null }, th: { name: 'Thai', engine: null }, he: { name: 'Hebrew', engine: null },
};

// ---------- Words ----------
const pairs = (s) => new Map(s.trim().split(/\s*\|\s*/).map((p) => { const i = p.lastIndexOf(' '); return p.slice(0, i).split(' ').map((k) => [k, p.slice(i + 1).replace(/_/g, ' ')]); }).flat());
// Roman spellings (several may share one line) and the Hindi word.
const HINDI = pairs(`main mai मैं|hoon hun hu हूँ|hai h है|hain hein हैं|ho हो|tha था|thi थी|the थे|hoga होगा|hogi होगी|honge होंगे|hua हुआ|hui हुई|hue हुए|hona होना|hota होता|hoti होती|hote होते|ye yeh यह|yahi यही|wo woh vo voh वो|wahi vahi वही|ve वे|
aap आप|aapka apka आपका|aapki apki आपकी|aapke apke आपके|aapko apko आपको|aapse आपसे|tum तुम|tumhara तुम्हारा|tumhari तुम्हारी|tumhare तुम्हारे|tumhe tumhen तुम्हें|tumko तुमको|tumse तुमसे|tumne तुमने|tu तू|tera तेरा|teri तेरी|tere तेरे|tujhe तुझे|
mera मेरा|meri मेरी|mere मेरे|mujhe muje mujhko मुझे|mujhse मुझसे|maine mene मैंने|hum ham हम|humne hamne हमने|hamara humara हमारा|hamari humari हमारी|hamare humare हमारे|humein hume hamein हमें|humko हमको|apna अपना|apni अपनी|apne अपने|khud खुद|
uska उसका|uski उसकी|uske उसके|usko usse उसको|use उसे|usne उसने|unka उनका|unki उनकी|unke उनके|unko उनको|iska इसका|iski इसकी|iske इसके|isko इसको|ise इसे|is इस|us उस|in इन|un उन|inka इनका|inko इनको|isliye इसलिए|
kya kyaa क्या|kyu kyun kyon क्यों|kyunki kyuki kyonki क्योंकि|kaise kese कैसे|kaisa कैसा|kaisi कैसी|kab कब|kahan kaha kidhar कहाँ|kaun kon कौन|kaunsa konsa कौनसा|kaunsi konsi कौनसी|kitna कितना|kitni कितनी|kitne कितने|kis किस|kisi किसी|kiska किसका|kisko किसको|
ka का|ki की|ke के|ko को|se से|mein men me में|par pe पर|tak तक|ne ने|bhi भी|hi ही|to toh तो|aur or और|ya या|lekin लेकिन|magar मगर|agar अगर|phir fir फिर|jab जब|tab तब|ab अब|abhi अभी|kabhi कभी|jo जो|jaise जैसे|jaisa जैसा|waise vaise वैसे|aise ऐसे|aisa ऐसा|aisi ऐसी|taaki taki ताकि|warna varna वरना|bina बिना|saath sath साथ|liye lie लिए|baad bad बाद|pehle pahle पहले|pehla पहला|
nahi nahin nai nhi नहीं|na ना|mat मत|haan han haa हाँ|ji जी|haanji हाँजी|bas बस|sirf सिर्फ|bahut bohot bahot bohut बहुत|thoda thora थोड़ा|thodi थोड़ी|thode थोड़े|zyada jyada ज़्यादा|kam कम|kuch kuchh कुछ|koi कोई|sab सब|sabhi सभी|sabse सबसे|sabko सबको|har हर|poora pura पूरा|poori puri पूरी|aadha आधा|ek एक|do दो|teen तीन|char chaar चार|paanch panch पाँच|chhe chhah छह|saat सात|aath आठ|nau नौ|das दस|sau सौ|hazaar hazar हज़ार|lakh लाख|crore करोड़|dono दोनों|
aaj आज|kal कल|parso परसों|subah सुबह|shaam sham शाम|raat रात|dopahar दोपहर|din दिन|roz रोज़|hafte हफ़्ते|mahina महीना|mahine महीने|saal साल|samay समय|waqt vaqt वक़्त|der देर|jaldi जल्दी|dhire dheere धीरे|turant तुरंत|baje बजे|ghanta घंटा|ghante घंटे|
yaar yar यार|bhai भाई|bhaiya भैया|didi दीदी|behen bahan बहन|dost दोस्त|dosto दोस्तों|dosti दोस्ती|beta बेटा|maa माँ|mummy मम्मी|papa पापा|ghar घर|log लोग|logon लोगों|ladka लड़का|ladki लड़की|baccha bachcha बच्चा|bacche bachche बच्चे|insaan इंसान|duniya दुनिया|zindagi jindagi ज़िंदगी|dil दिल|mann man मन|naam नाम|baat बात|baatein baten बातें|kaam काम|cheez चीज़|cheezein चीज़ें|jagah जगह|tarah तरह|matlab मतलब|sach सच|jhooth झूठ|pyaar pyar प्यार|pyaara pyara प्यारा|pyaari pyari प्यारी|khushi ख़ुशी|khush ख़ुश|dukh दुख|gussa गुस्सा|dar डर|yaad yad याद|neend नींद|sapna सपना|sapne सपने|maza maja mazaa मज़ा|maze मज़े|mazedaar mazedar majedar मज़ेदार|mazaak mazak मज़ाक|masti मस्ती|gaana gana गाना|gaane gane गाने|naach nach नाच|khel खेल|khana khaana खाना|paani pani पानी|chai chaay चाय|doodh दूध|roti रोटी|chawal चावल|garam गरम|thanda ठंडा|mausam मौसम|barish baarish बारिश|dhoop धूप|paisa पैसा|paise पैसे|rupaye rupay rupaiye रुपये|kitab किताब|sawal सवाल|jawab जवाब|madad मदद|intezaar intezar इंतज़ार|koshish कोशिश|himmat हिम्मत|dhyan ध्यान|khayal khyal ख़याल|kismat क़िस्मत|shuru शुरू|khatam khatm ख़त्म|band बंद|chalu चालू|taiyar tayyar तैयार|zaroor jarur zarur ज़रूर|zaroorat jarurat ज़रूरत|zaroori jaruri ज़रूरी|shayad शायद|bilkul बिल्कुल|ekdum एकदम|sahi सही|galat ग़लत|theek thik thek ठीक|accha acha achha अच्छा|achhi acchi achi अच्छी|achhe acche ache अच्छे|bura बुरा|buri बुरी|bure बुरे|badhiya badiya बढ़िया|mast मस्त|sundar सुंदर|khoobsurat khubsurat ख़ूबसूरत|bada बड़ा|badi बड़ी|bade बड़े|chhota chota छोटा|chhoti choti छोटी|chhote chote छोटे|naya नया|nayi नई|naye नए|purana पुराना|purani पुरानी|pagal पागल|bewakoof bewkoof बेवकूफ़|hoshiyar होशियार|akela अकेला|akeli अकेली|asli असली|nakli नक़ली|aasan asan आसान|mushkil मुश्किल|tez तेज़|
karna करना|karne करने|karta करता|karti करती|karte करते|karo करो|kar कर|kare करे|karein karen करें|karunga करूँगा|karungi करूँगी|karoge करोगे|karenge करेंगे|karega करेगा|kiya किया|kiye किए|kijiye किजिए|raha रहा|rahi रही|rahe रहे|rehna rahna रहना|raho रहो|gaya गया|gayi gai गई|gaye गए|jaana jana जाना|jaane जाने|jaata jata जाता|jaati जाती|jaate jate जाते|jao jaao जाओ|jaunga जाऊँगा|jayenge जाएँगे|jayega jaega जाएगा|jaye जाए|aana ana आना|aata ata आता|aati ati आती|aate ate आते|aao ao आओ|aaya aya आया|aayi ayi आई|aaye aye आए|aaunga aunga आऊँगा|aayega ayega आएगा|aaiye आइए|dena देना|deta देता|deti देती|dete देते|dedo दे_दो|dunga doonga दूँगा|dungi doongi दूँगी|diya दिया|diye दिए|dijiye दीजिए|lena लेना|leta लेता|lelo ले_लो|liya लिया|lo लो|le ले|de दे|lagta लगता|lagti लगती|lagte लगते|laga लगा|lagi लगी|lage लगे|lagao लगाओ|chahiye चाहिए|chahte चाहते|chahta चाहता|chahti चाहती|sakta सकता|sakti सकती|sakte सकते|bolo बोलो|bol बोल|bola बोला|bolna बोलना|bolta बोलता|batao बताओ|bata बता|bataya बताया|batana बताना|bataiye बताइए|suno सुनो|sun सुन|suna सुना|sunna सुनना|sunao सुनाओ|dekho देखो|dekh देख|dekha देखा|dekhna देखना|dekhte देखते|dekhta देखता|dikhao दिखाओ|chalo चलो|chal चल|chala चला|chalna चलना|chalao चलाओ|chalte चलते|kholo खोलो|khol खोल|khola खोला|kholna खोलना|khelo खेलो|khelte खेलते|khelna खेलना|khelenge खेलेंगे|khao खाओ|khaya खाया|piyo पियो|pio पियो|peena पीना|piya पिया|socho सोचो|soch सोच|socha सोचा|sochna सोचना|samajh समझ|samjho समझो|samjha समझा|samjhe समझे|pata पता|jaanta janta जानता|jaanti janti जानती|jaante jante जानते|milna मिलना|milte मिलते|milenge मिलेंगे|mila मिला|mil मिल|milega मिलेगा|likho लिखो|likha लिखा|likhna लिखना|padho पढ़ो|padhna पढ़ना|padhai पढ़ाई|hasna हँसना|hans हँस|hasao हँसाओ|hansi हँसी|rona रोना|ro रो|rukो रुको|ruko रुको|ruk रुक|baitho बैठो|baith बैठ|baitha बैठा|baithi बैठी|baithe बैठे|utho उठो|uth उठ|sona सोना|so सो|jao जाओ|karke करके|rakho रखो|rakhna रखना|nacho नाचो|nachta नाचता|gao गाओ|gaata गाता|puchho pucho पूछो|puchha पूछा|bhejo भेजो|bhej भेज|dhundo dhoondo ढूँढो|yahan yaha idhar यहाँ|wahan vahan waha वहाँ|upar ऊपर|neeche niche नीचे|andar अंदर|bahar baahar बाहर|paas पास|door दूर|saamne samne सामने|
namaste नमस्ते|kripya कृपया|namaskar नमस्कार|shukriya शुक्रिया|dhanyavaad dhanyawad धन्यवाद|swagat स्वागत|alvida अलविदा|maaf माफ़|maafi माफ़ी|arre are arey अरे|oye oy ओए|wah vah waah वाह|shabash शाबाश|uff उफ़|hmm हम्म|hare हरे|chup चुप|hanuman हनुमान|bharat भारत|hindi हिंदी|dilli दिल्ली|garmi गर्मी|sardi सर्दी|bimar beemar बीमार|dawai दवाई|dard दर्द|aankh आँख|aankhein आँखें|haath hath हाथ|pair पैर|muh मुँह|awaaz awaz avaz आवाज़|roshni रोशनी|kutta कुत्ता|billi बिल्ली|phool फूल|chand चाँद|suraj सूरज|sitare सितारे|aasman आसमान|bhook bhukh भूख|pyaas प्यास|bore बोर|bezti बेइज़्ज़ती|kamaal kamal कमाल|zabardast jabardast ज़बरदस्त|dhamaal धमाल|jhakaas झकास`);
// English words common in Hindi talk, spelt as they sound.
const ENGLISH = pairs(`hello हेलो|hey हे|bye बाय|good गुड|morning मॉर्निंग|night नाइट|evening इवनिंग|afternoon आफ़्टरनून|ok okay ओके|yes यस|no नो|please प्लीज़|sorry सॉरी|thanks थैंक्स|thank थैंक|you यू|welcome वेलकम|happy हैप्पी|birthday बर्थडे|party पार्टी|friend फ़्रेंड|friends फ़्रेंड्स|game गेम|games गेम्स|music म्यूज़िक|song सॉन्ग|songs सॉन्ग्स|dance डांस|movie मूवी|video वीडियो|videos वीडियोज़|photo फ़ोटो|photos फ़ोटोज़|camera कैमरा|phone फ़ोन|mobile मोबाइल|computer कंप्यूटर|laptop लैपटॉप|screen स्क्रीन|desktop डेस्कटॉप|window विंडो|windows विंडोज़|keyboard कीबोर्ड|mouse माउस|speaker स्पीकर|mic माइक|microphone माइक्रोफ़ोन|volume वॉल्यूम|battery बैटरी|charger चार्जर|charge चार्ज|charging चार्जिंग|internet इंटरनेट|wifi वाईफ़ाई|bluetooth ब्लूटूथ|browser ब्राउज़र|website वेबसाइट|google गूगल|chrome क्रोम|youtube यूट्यूब|whatsapp व्हाट्सऐप|instagram इंस्टाग्राम|facebook फ़ेसबुक|telegram टेलीग्राम|spotify स्पॉटिफ़ाई|notepad नोटपैड|excel एक्सेल|word वर्ड|email ईमेल|mail मेल|message मैसेज|messages मैसेजेस|chat चैट|call कॉल|file फ़ाइल|files फ़ाइल्स|folder फ़ोल्डर|document डॉक्यूमेंट|resume रेज़्यूमे|download डाउनलोड|downloads डाउनलोड्स|upload अपलोड|save सेव|delete डिलीट|copy कॉपी|paste पेस्ट|open ओपन|close क्लोज़|start स्टार्ट|stop स्टॉप|play प्ले|pause पॉज़|search सर्च|type टाइप|click क्लिक|button बटन|link लिंक|app ऐप|apps ऐप्स|software सॉफ़्टवेयर|update अपडेट|install इंस्टॉल|password पासवर्ड|setting सेटिंग|settings सेटिंग्स|system सिस्टम|memory मेमोरी|time टाइम|timer टाइमर|alarm अलार्म|reminder रिमाइंडर|remind रिमाइंड|minute मिनट|minutes मिनट|second सेकंड|seconds सेकंड|hour आवर|hours आवर्स|week वीक|weekend वीकेंड|month मंथ|year ईयर|today टुडे|tomorrow टुमॉरो|monday मंडे|tuesday ट्यूज़डे|wednesday वेडनेसडे|thursday थर्सडे|friday फ़्राइडे|saturday सैटरडे|sunday संडे|meeting मीटिंग|office ऑफ़िस|school स्कूल|college कॉलेज|class क्लास|exam एग्ज़ाम|teacher टीचर|student स्टूडेंट|homework होमवर्क|project प्रोजेक्ट|code कोड|coding कोडिंग|python पाइथन|program प्रोग्राम|job जॉब|boss बॉस|team टीम|work वर्क|break ब्रेक|coffee कॉफ़ी|tea टी|pizza पिज़्ज़ा|burger बर्गर|biryani बिरयानी|water वॉटर|food फ़ूड|breakfast ब्रेकफ़ास्ट|lunch लंच|dinner डिनर|cricket क्रिकेट|football फ़ुटबॉल|match मैच|ball बॉल|score स्कोर|win विन|train ट्रेन|bus बस|car कार|bike बाइक|flight फ़्लाइट|ticket टिकट|hotel होटल|shopping शॉपिंग|online ऑनलाइन|offline ऑफ़लाइन|order ऑर्डर|payment पेमेंट|bill बिल|bank बैंक|doctor डॉक्टर|hospital हॉस्पिटल|medicine मेडिसिन|life लाइफ़|love लव|heart हार्ट|mood मूड|smile स्माइल|joke जोक|jokes जोक्स|funny फ़नी|fun फ़न|cool कूल|nice नाइस|great ग्रेट|best बेस्ट|super सुपर|awesome ऑसम|amazing अमेज़िंग|perfect परफ़ेक्ट|beautiful ब्यूटिफ़ुल|cute क्यूट|smart स्मार्ट|sweet स्वीट|strong स्ट्रॉन्ग|fast फ़ास्ट|slow स्लो|easy ईज़ी|hard हार्ड|difficult डिफ़िकल्ट|simple सिंपल|free फ़्री|busy बिज़ी|ready रेडी|tired टायर्ड|tension टेंशन|stress स्ट्रेस|relax रिलैक्स|chill चिल|sure श्योर|really रियली|actually ऐक्चुअली|basically बेसिकली|problem प्रॉब्लम|issue इशू|solution सॉल्यूशन|idea आइडिया|plan प्लान|help हेल्प|try ट्राई|check चेक|change चेंज|share शेयर|send सेंड|list लिस्ट|note नोट|number नंबर|name नेम|power पावर|energy एनर्जी|hero हीरो|heroes हीरोज़|robot रोबोट|magic मैजिक|weather वेदर|news न्यूज़|report रिपोर्ट|market मार्केट|light लाइट|lights लाइट्स|fan फ़ैन|ac एसी|tv टीवी|room रूम|bathroom बाथरूम|the द|and ऐंड|of ऑफ़|for फ़ॉर|my माय|your योर|this दिस|that दैट|new न्यू|old ओल्ड|one वन|two टू|three थ्री|all ऑल|very वेरी|just जस्ट|only ओनली|because बिकॉज़|with विद|about अबाउट|it इट|i आई|we वी|can कैन|will विल|not नॉट|bro ब्रो|dude ड्यूड|sir सर|madam मैडम|boy बॉय|girl गर्ल|baby बेबी|world वर्ल्ड|india इंडिया|english इंग्लिश|wow वाओ|percent परसेंट|rupees रुपीज़|dollars डॉलर्स|degrees डिग्रीज़|minus माइनस|plus प्लस|deskling डेस्कलिंग|mochi मोची |gym जिम|health हेल्थ|sleep स्लीप|late लेट|early अर्ली|last लास्ट|next नेक्स्ट|first फ़र्स्ट|side साइड|line लाइन|point पॉइंट|level लेवल|mode मोड|brain ब्रेन|step स्टेप|exercise एक्सरसाइज़|focus फ़ोकस|cheers चीयर्स|congratulations कॉन्ग्रैचुलेशन्स|congrats कॉन्ग्रैट्स`);
// Hindi spellings that are also English words, so they prove nothing about the language.
const BOTH = new Set('main me to the is us in use so do or par hi are hum ham log man din tab ab jab har kam sun lie bad band pair door mast bore hue h ho ya ji na ne ne se ki ko ke ka pe men mat tak bas sab ek ate ana ye de le lo ro un ve yar tu kis beta papa mummy lakh crore pio maze gao vah char dar tera hare bol tha chai chand kamal kal mil sir'.split(' '));
const ENGLISH_GLUE = new Set("the is are am was were be been you your i my me it its it's we our they he she and or but of in on at to for with this that what how when where why who can could will would should do does did don't i'm you're let's have has had not no yes if so as from by an a just there here please want need".split(' '));
// Little words that only one of these languages uses.
const LATIN = Object.fromEntries(Object.entries({
  es: 'el los las una qué que está estoy cómo para por muy pero gracias hola eres es con mi tu hoy buenos días y', fr: 'le les des une est bonjour merci comment vas jouer ensemble avec aujourd hui je suis tu vous nous et pas pour avec merci bonjour très que qui dans mon ça aujourd ce', de: 'der die das und ist ich du nicht ein eine mit für wie geht mir dir danke hallo heute sehr auch guten tag wir', it: 'il che di è sono una per non con ciao grazie come stai oggi molto gli della questo buongiorno', pt: 'o os uma você não é está para com obrigado olá muito hoje como eu bom dia meu', id: 'yang dan di ini itu saya kamu tidak apa kabar untuk dengan terima kasih hari selamat', nl: 'het een en ik je niet van dat hoe gaat met dank hallo vandaag goed mijn', tr: 'bir ve bu ben sen nasılsın için değil çok merhaba teşekkür bugün iyi', pl: 'jest nie i się jak dziękuję cześć dzisiaj bardzo dzień dobry na', vi: 'là và của tôi bạn không xin chào cảm ơn hôm nay rất',
}).map(([k, v]) => [k, new Set(v.split(' '))]));
const SCRIPTS = [['te', /[\u0C00-\u0C7F]/g], ['ta', /[\u0B80-\u0BFF]/g], ['kn', /[\u0C80-\u0CFF]/g], ['ml', /[\u0D00-\u0D7F]/g], ['bn', /[\u0980-\u09FF]/g], ['gu', /[\u0A80-\u0AFF]/g], ['pa', /[\u0A00-\u0A7F]/g], ['or', /[\u0B00-\u0B7F]/g], ['hi', /[\u0900-\u0963\u0970-\u097F]/g], ['ja', /[\u3040-\u30FF]/g], ['zh', /[\u4E00-\u9FFF]/g], ['ko', /[\uAC00-\uD7AF]/g], ['ar', /[\u0600-\u06FF]/g], ['ru', /[\u0400-\u04FF]/g], ['el', /[\u0370-\u03FF]/g], ['th', /[\u0E00-\u0E7F]/g], ['he', /[\u0590-\u05FF]/g], ['latin', /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]/g]];
const INDIC = { hi: 0x900, mr: 0x900, bn: 0x980, as: 0x980, pa: 0xA00, gu: 0xA80, or: 0xB00, ta: 0xB80, te: 0xC00, kn: 0xC80, ml: 0xD00 };
const wordsOf = (text) => text.toLowerCase().match(/[\p{L}\p{M}'’]+/gu) ?? [];

/** The language of a text: 'en', 'hi' (also when Hindi is written in English letters), 'te' ... `hint` settles a tie. */
export function detect(text, hint = 'en') {
  const counts = SCRIPTS.map(([k, re]) => [k, (text.match(re) ?? []).length]), found = Object.fromEntries(counts);
  if (found.ja) return 'ja'; // Japanese also uses Chinese signs
  const [script, n] = counts.slice(0, -1).reduce((a, b) => b[1] > a[1] ? b : a);
  const glue = wordsOf(text).filter((w) => ENGLISH_GLUE.has(w) && !HINDI.has(w)).length; // English words that Hindi never uses
  if (n && (INDIC[script] ? wordsOf(text).filter((w) => ENGLISH_GLUE.has(w)).length < 2 || found.latin <= n * 2 : n * 3 >= found.latin)) { // each sign of these scripts carries more sound than a letter
    if (script === 'hi' && /(^|\s)(आहे|आहेत|नाही|मी|तुम्ही|काय|आणि|माझ\S*|तुझ\S*|कसे|कसा|कशी|झाल\S*|होत\u0947\S*|खूप)(?=[\s,.!?।]|$)/u.test(text)) return 'mr';
    if (script === 'bn' && /[ৰৱ]/.test(text)) return 'as';
    if (script === 'ar') return /[ٹڈڑںےھ]/.test(text) ? 'ur' : /[پچژگ]/.test(text) ? 'fa' : 'ar';
    if (script === 'ru' && /[іїєґ]/i.test(text)) return 'uk';
    return script;
  }
  const words = wordsOf(text); if (!words.length) return hint;
  const hindi = words.filter((w) => !BOTH.has(w) && (HINDI.has(w) || HINDI.has(squash(w)))).length, maybe = words.filter((w) => HINDI.has(w) && BOTH.has(w) && !ENGLISH_GLUE.has(w)).length;
  const english = words.filter((w) => ENGLISH_GLUE.has(w) || (!HINDI.has(w) && ENGLISH.has(w))).length;
  const [other, hits] = Object.entries(LATIN).map(([k, set]) => [k, words.filter((w) => set.has(w)).length]).reduce((a, b) => b[1] > a[1] ? b : a);
  if (hits >= 2 && hits > hindi && hits > english && hits * 4 >= words.length) return other;
  if (hindi && hindi * 2 + maybe > glue * 2) return 'hi';
  if (!hindi && !english && maybe >= 2) return 'hi';
  if (hint === 'hi' && !glue && (hindi || maybe || words.length <= 2)) return 'hi';
  return hint in LATIN ? hint : 'en';
}

const squash = (w) => w.replace(/(.)\1{2,}/g, '$1$1'), single = (w) => w.replace(/(.)\1+/g, '$1');
const CONSONANT = { chh: 'छ', ksh: 'क्ष', kh: 'ख', gh: 'घ', ch: 'च', jh: 'झ', th: 'थ', dh: 'ध', ph: 'फ', bh: 'भ', sh: 'श', gy: 'ग्य', ck: 'क', k: 'क', g: 'ग', c: 'क', j: 'ज', t: 'त', d: 'द', n: 'न', p: 'प', b: 'ब', m: 'म', y: 'य', r: 'र', l: 'ल', v: 'व', w: 'व', s: 'स', h: 'ह', f: 'फ़', z: 'ज़', q: 'क', x: 'क्स' };
const VOWEL = { aa: ['आ', 'ा'], ai: ['ऐ', 'ै'], au: ['औ', 'ौ'], ee: ['ई', 'ी'], ea: ['ई', 'ी'], ao: ['आओ', 'ाओ'], ae: ['आए', 'ाए'], ei: ['ऐ', 'ै'], ii: ['ई', 'ी'], oo: ['ऊ', 'ू'], ou: ['औ', 'ौ'], uu: ['ऊ', 'ू'], a: ['अ', ''], i: ['इ', 'ि'], u: ['उ', 'ु'], e: ['ए', 'े'], o: ['ओ', 'ो'] };
/** One unknown word by its letters: "karunga" to "करुंगा". */
function spell(word) {
  word = word.replace(/(?<=[^aeiou])a(?=y[aei]$)/, 'aa').replace(/aiye$/, 'aaie').replace(/aye$/, 'aae').replace(/iye$/, 'ie'); // bulaya, muskuraiye, rakhiye
  const bits = word.match(/chh|ksh|kh|gh|ch|jh|th|dh|ph|bh|sh|gy|ck|aa|ai|au|ee|ea|ao|ae|ei|ii|oo|ou|uu|[a-z]/g) ?? []; let out = '', after = false; // after: the last sign is a consonant with its silent "a"
  bits.forEach((b, i) => {
    const next = bits[i + 1], end = i === bits.length - 1;
    if (VOWEL[b]) { out += end && b === 'a' && i ? 'ा' : end && b === 'i' && after ? 'ी' : end && b === 'u' && after ? 'ू' : VOWEL[b][after ? 1 : 0]; after = false; return; }
    if ((b === 'n' || b === 'm') && i && !after && next && !VOWEL[next] && next !== b && next !== 'y' && next !== 'h') { out += 'ं'; return; }
    out += CONSONANT[b]; after = true;
    if (next && !VOWEL[next] && (i === 0 || next === b || next === 'y' || (b === 's' && /^[tkp]/.test(next)))) out += '्';
  });
  return out;
}
const LETTERS = 'ए बी सी डी ई एफ़ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड'.split(' ');
/** Hindi and English words in English letters, written the way Hindi writes them. Everything else stays. */
export function hinglish(text) {
  const shouting = !/[a-z]/.test(text);
  const words = text.match(/[A-Za-z]+(?:['’][A-Za-z]+)?|[^A-Za-z]+/g) ?? [], known = (w) => HINDI.get(w) ?? ENGLISH.get(w);
  return words.map((raw, i) => {
    if (!/^[A-Za-z]/.test(raw)) return raw;
    const w = raw.toLowerCase().replace(/['’]/g, ''), short = squash(w);
    if (/^(ha){2,}h?$/.test(w)) return 'हा हा'; if (/^(he){2,}h?$/.test(w)) return 'हे हे'; if (/^hm+$/.test(w)) return 'हम्म';
    if (w === 'the') { const next = (words[i + 2] ?? '').toLowerCase(); if (!HINDI.has(next) && ENGLISH.has(next)) return 'द'; } // "the best" is English, "wo the" is Hindi
    if (w === 'hi' && !i) return 'हाय'; // "hi yaar", but "aap hi"
    if (raw.length > 1 && raw.length < 6 && raw === raw.toUpperCase() && (!shouting || !/[aeiou]/.test(w)) && !known(w)) return { RAM: 'रैम', PIN: 'पिन', SIM: 'सिम', NASA: 'नासा' }[raw] ?? [...w].map((c) => LETTERS[c.charCodeAt(0) - 97]).join(' ');
    if (raw.length === 1 && w !== 'h' && w !== 'i') return LETTERS[w.charCodeAt(0) - 97];
    return known(w) ?? known(short) ?? known(single(w)) ?? spell(short);
  }).join('');
}
/** Devanagari to another Indian script. Unicode gives all of them the same order, so a letter is moved by a fixed step. */
export function toScript(text, lang) {
  const step = (INDIC[lang] ?? 0x900) - 0x900; if (!step) return text;
  const south = 'te kn ml ta or'.includes(lang), bare = '(?<=[\\u0915-\\u0939]\\u093C?)'; // these scripts say the silent "a" unless it is struck out
  if (south) text = text.normalize('NFD').replace(/(?<=[\u0915-\u0939]\u093C?)ै(?=[टडपबमकगन])/g, '्या').replace(/ाइ/g, 'ै').replace(/ाउ/g, 'ौ').replace(/ॉ/g, 'ा')
    .replace(new RegExp(bare + '(?=[^\\u0900-\\u0963]|$)', 'g'), '्').replace(new RegExp('(?<=[\\u093E-\\u094C\\u0902][\\u0915-\\u0939]\\u093C?)(?=[\\u0915-\\u0939]\\u093C?[\\u093E-\\u094D])', 'g'), '्');
  if (lang === 'bn' || lang === 'as') text = text.replace(/(?<=[क-ह])ै(?=[टडपबमकगन])/g, '्या').replace(/ॉ/g, '').replace(/ियो/g, 'िओ');
  let s = text.normalize('NFD').replace(/\u093C/g, '').replace(/ऑ/g, 'ओ').replace(/ॉ/g, 'ो').replace(/ऍ/g, 'ए').replace(/ॅ/g, 'े').replace(/ँ/g, 'ं');
  if (lang === 'ta') s = s.replace(/[खगघ]/g, 'क').replace(/[छ]/g, 'च').replace(/झ/g, 'ज').replace(/[ठडढ]/g, 'ट').replace(/[थदध]/g, 'त').replace(/[फबभ]/g, 'प').replace(/श/g, 'ஷ').replace(/ं/g, 'न्');
  if (lang === 'bn' || lang === 'as' || lang === 'or') s = s.replace(/व/g, 'ब');
  return s.replace(/[\u0900-\u0963]/g, (c) => String.fromCharCode(c.charCodeAt(0) + step)).normalize('NFC');
}

// ---------- Numbers ----------
const EN = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), EN10 = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const HI = 'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(' ');
const TE = 'సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పందొమ్మిది'.split(' '), TE10 = '  ఇరవై ముప్పై నలభై యాభై అరవై డెబ్బై ఎనభై తొంభై'.split(' ');
const DIGITS = Object.fromEntries(Object.entries({ // ponytail: these languages read a number digit by digit; add full tables when someone who speaks them can check
  ta: 'பூஜ்ஜியம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது', kn: 'ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು', ml: 'പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത്', bn: 'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয়', as: 'শূন্য এক দুই তিনি চাৰি পাঁচ ছয় সাত আঠ ন', mr: 'शून्य एक दोन तीन चार पाच सहा सात आठ नऊ', gu: 'શૂન્ય એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ', pa: 'ਸਿਫ਼ਰ ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ', or: 'ଶୂନ ଏକ ଦୁଇ ତିନି ଚାରି ପାଞ୍ଚ ଛଅ ସାତ ଆଠ ନଅ',
}).map(([k, v]) => [k, v.split(' ')]));
const digits = (s, lang) => [...s].map((d) => (lang === 'en' ? EN : lang === 'hi' ? HI : lang === 'te' ? TE : DIGITS[lang])[d]).join(' ');
/** A whole number in words: English, Hindi, Telugu. */
export function count(n, lang, indian = false) {
  if (n >= 1e12) return digits(String(n), lang);
  const part = (size, one, many = one) => { const q = Math.floor(n / size), r = n % size; return `${count(q, lang, indian)} ${r ? one : many}${r ? ' ' + count(r, lang, indian) : ''}`; };
  if (lang === 'hi') return n < 100 ? HI[n] : n < 1000 ? part(100, 'सौ') : n < 1e5 ? part(1000, 'हज़ार') : n < 1e7 ? part(1e5, 'लाख') : part(1e7, 'करोड़');
  if (lang === 'te') {
    if (n < 20) return TE[n]; if (n < 100) return TE10[Math.floor(n / 10)] + (n % 10 ? ' ' + TE[n % 10] : '');
    if (n === 100) return 'వంద'; if (n < 200) return 'నూట ' + count(n - 100, lang); if (n < 1000) return part(100, 'వందల', 'వందలు');
    if (n >= 1000 && n < 2000) return 'వెయ్యి' + (n % 1000 ? ' ' + count(n % 1000, lang) : ''); if (n < 1e5) return part(1000, 'వేల', 'వేలు');
    if (n >= 1e5 && n < 2e5) return n % 1e5 ? 'లక్ష ' + count(n % 1e5, lang) : 'లక్ష'; return n < 1e7 ? part(1e5, 'లక్షల', 'లక్షలు') : part(1e7, 'కోట్ల', 'కోట్లు');
  }
  if (n < 20) return EN[n]; if (n < 100) return EN10[Math.floor(n / 10)] + (n % 10 ? ' ' + EN[n % 10] : '');
  if (n < 1000) return EN[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + count(n % 100, lang) : '');
  if (n < 1e5 || (!indian && n < 1e6)) return part(1000, 'thousand');
  return indian ? n < 1e7 ? part(1e5, 'lakh') : part(1e7, 'crore') : n < 1e9 ? part(1e6, 'million') : part(1e9, 'billion');
}
const SAY = {
  en: { point: 'point', minus: 'minus', to: 'to', percent: 'percent', money: { '₹': 'rupees', $: 'dollars', '€': 'euros', '£': 'pounds' }, deg: 'degrees', and: 'and', plus: 'plus', equals: 'equals', at: 'at', dot: 'dot', units: { gb: 'gigabytes', mb: 'megabytes', kb: 'kilobytes', tb: 'terabytes', km: 'kilometres', kg: 'kilos', cm: 'centimetres', mm: 'millimetres', ms: 'milliseconds', ghz: 'gigahertz', hz: 'hertz', mins: 'minutes', min: 'minutes', hrs: 'hours', hr: 'hours', secs: 'seconds', sec: 'seconds' } },
  hi: { point: 'पॉइंट', minus: 'माइनस', to: 'से', percent: 'परसेंट', money: { '₹': 'रुपये', $: 'डॉलर', '€': 'यूरो', '£': 'पाउंड' }, deg: 'डिग्री', and: 'और', plus: 'प्लस', equals: 'बराबर', at: 'ऐट', dot: 'डॉट', units: { gb: 'जीबी', mb: 'एमबी', kb: 'केबी', tb: 'टीबी', km: 'किलोमीटर', kg: 'किलो', cm: 'सेंटीमीटर', mm: 'मिलीमीटर', ms: 'मिलीसेकंड', ghz: 'गीगाहर्ट्ज़', hz: 'हर्ट्ज़', mins: 'मिनट', min: 'मिनट', hrs: 'घंटे', hr: 'घंटा', secs: 'सेकंड', sec: 'सेकंड' } },
  te: { point: 'పాయింట్', minus: 'మైనస్', to: 'నుండి', percent: 'శాతం', money: { '₹': 'రూపాయలు', $: 'డాలర్లు', '€': 'యూరోలు', '£': 'పౌండ్లు' }, deg: 'డిగ్రీలు', and: 'మరియు', plus: 'ప్లస్', equals: 'సమానం', at: 'ఎట్', dot: 'డాట్', units: { gb: 'జీబీ', mb: 'ఎంబీ', kb: 'కేబీ', tb: 'టీబీ', km: 'కిలోమీటర్లు', kg: 'కిలోలు', cm: 'సెంటీమీటర్లు', min: 'నిమిషాలు', mins: 'నిమిషాలు', hr: 'గంట', hrs: 'గంటలు', sec: 'సెకన్లు', secs: 'సెకన్లు' } },
};
const DEVA_DIGITS = /[०-९౦-౯০-৯૦-૯੦-੯୦-୯௦-௯೦-೯൦-൯]/g;
const clockHindi = (h, m, ap) => {
  const day = !ap ? '' : ap === 'a' ? (h === 12 ? 'रात ' : 'सुबह ') : h === 12 || h < 4 ? 'दोपहर ' : h < 8 ? 'शाम ' : 'रात ';
  return day + (m === 0 ? `${HI[h]} बजे` : m === 30 && h > 2 ? `साढ़े ${HI[h]} बजे` : m === 30 ? `${h === 1 ? 'डेढ़' : h === 2 ? 'ढाई' : 'साढ़े ' + HI[h]} बजे` : m === 15 ? `सवा ${HI[h]} बजे` : m === 45 ? `पौने ${HI[h % 12 + 1]} बजे` : `${HI[h]} बजकर ${HI[m]} मिनट`);
};
/** Digits and signs to words, for the languages whose voices know only letters. */
export function numbers(text, lang) {
  let s = text.replace(DEVA_DIGITS, (d) => String((d.charCodeAt(0) & 15) - 6 & 15)).replace(/\bRs\.?\s*(?=\d)/gi, '₹');
  if (!/[\d%&+=@°₹$€£]/.test(s)) return s;
  const w = SAY[lang] ?? SAY.en, full = lang in SAY, whole = (raw) => {
    const plain = raw.replace(/,/g, ''), indian = /^\d{1,2}(,\d\d)+,\d{3}$/.test(raw);
    return plain.length > 9 || (plain.length > 1 && plain[0] === '0') || !full ? digits(plain, lang) : count(Number(plain), lang, indian);
  }, number = (raw) => { const [a, b] = raw.split('.'); return whole(a) + (+b ? ` ${w.point} ${digits(b.replace(/(?<=.)0+$/, ''), lang)}` : ''); };
  const N = '\\d[\\d,]*(?:\\.\\d+)?(?<!,)', re = (body, flags = 'gi') => new RegExp(body, flags);
  s = s.replace(/\b(\d{1,2}):(\d\d)(?::\d\d)?\s*(?:([ap])\.?m\b\.?)?(\s*(?:बजे|baje))?/gi, (all, h, m, ap) => {
    h = Number(h); m = Number(m); if (h > 24 || m > 59) return all; ap = ap?.toLowerCase();
    if (lang === 'hi') { if (!ap && h > 12) { ap = 'p'; h -= 12; } return clockHindi(h || 12, m, ap); }
    if (lang === 'te') return `${TE[h] ?? count(h, 'te')} గంటల${m ? ' ' + count(m, 'te') + ' నిమిషాలు' : 'కు'}`;
    if (!full) return `${digits(String(h), lang)} ${m ? digits(String(m), lang) : ''}`;
    return `${count(h, 'en')}${m ? (m < 10 ? ' oh ' : ' ') + count(m, 'en') : ap ? '' : " o'clock"}${ap ? ` ${ap.toUpperCase()} M` : ''}`;
  });
  if (lang === 'hi') s = s.replace(/\b(\d{1,2})\s*([ap])\.?m\b\.?/gi, (all, h, ap) => h > 0 && h < 13 ? clockHindi(Number(h), 0, ap.toLowerCase()) : all);
  if (lang === 'en') s = s.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_, n) => count(Number(n), 'en').replace(/(\S+)$/, (l) => ({ one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' })[l] ?? (l.endsWith('y') ? l.slice(0, -1) + 'ieth' : l + 'th')))
    .replace(/(?<![₹$€£\d,.])\b(1[1-9]|20)(\d\d)\b(?![,.]?\d|\s*(?:%|[kmgt]b\b|rupees|dollars|times))/gi, (_, a, b) => a === '20' && b < 10 ? count(Number(a + b), 'en') : `${count(Number(a), 'en')} ${b === '00' ? 'hundred' : b < 10 ? 'oh ' + EN[Number(b)] : count(Number(b), 'en')}`); // years
  s = s.replace(re(`(^|\\s)[-−](?=\\d)`), `$1${w.minus} `).replace(re(`([₹$€£])\\s*(${N})(\\s*(?:lakh|crore|million|billion|thousand|लाख|करोड़|हज़ार))?`), (_, sign, n, big = '') => `${number(n)}${big} ${n === '1' && !big && lang === 'en' ? w.money[sign].slice(0, -1) : w.money[sign]}`)
    .replace(re(`(${N})\\s*°\\s*([CF])?\\b`), (_, n, u) => `${number(n)} ${w.deg}${u && lang === 'en' ? (u.toUpperCase() === 'C' ? ' celsius' : ' fahrenheit') : ''}`)
    .replace(re(`(${N})\\s*[-–]\\s*(?=${N})`), (_, n) => `${number(n)} ${w.to} `)
    .replace(re(`(${N})\\s*(${Object.keys(w.units).sort((a, b) => b.length - a.length).join('|')})\\b`), (_, n, u) => { const unit = w.units[u.toLowerCase()]; return `${number(n)} ${n === '1' && lang === 'en' ? unit.replace(/s$/, '') : unit}`; })
    .replace(re(`(${N})\\s*%`), (_, n) => `${number(n)} ${w.percent}`)
    .replace(re(N), (n) => ` ${number(n)} `);
  if (lang === 'te') s = s.replace(/(వంద|వే|లక్ష|కోట్)లు +(?=రూపాయ|డాలర్|యూరో|పౌండ్|కిలో|డిగ్రీ|నిమిష|గంట|సెక|శాతం|జీబీ|ఎంబీ)/g, '$1ల ');
  return s.replace(/%/g, ` ${w.percent} `).replace(/&/g, ` ${w.and} `).replace(/\+/g, ` ${w.plus} `).replace(/=/g, ` ${w.equals} `).replace(/@/g, ` ${w.at} `).replace(/[₹$€£°]/g, ' ').replace(/ {2,}/g, ' ').replace(/ ([,.!?।])/g, '$1').trim();
}

// ---------- Cleaning and cutting ----------
/** Removes what should be seen but not read aloud: code, markdown, addresses, emoji. */
export function clean(text) {
  return text.normalize('NFC').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1').replace(/<\/?[a-z][^>\n]{0,200}>/gi, ' ')
    .replace(/\bhttps?:\/\/(?:www\.)?([^\s/?#)]+)[^\s)]*/gi, (_, host) => host.replace(/\./g, ' dot ')).replace(/\b(?:www\.)?([\w-]+)\.(com|in|org|net|io|ai|gov|edu|co)\b(?:\/\S*)?/gi, '$1 dot $2')
    .replace(/(?:[A-Z]:)?(?:\\[^\\\s]+)+\\([^\\\s]+)/gi, '$1').replace(/(\w)\.([a-z]\w{1,3})\b(?!\.)/gi, (_, a, ext) => `${a} dot ${ext === 'txt' ? 'text' : ext.toUpperCase()}`)
    .replace(/^\s*(?:[-*•‣]|#{1,6}|>)\s+/gm, '').replace(/^\s*(\d{1,2})[.)]\s+/gm, '$1, ').replace(/^\s*[-*_=]{3,}\s*$/gm, '').replace(/[*`~#|<>{}[\]\\^♪♫•→←©®™]/g, ' ').replace(/(^|\W)_+|_+(?=\W|$)/g, '$1').replace(/_/g, ' ')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200B-\u200D\u20E3]/gu, (c) => c === '\u200C' || c === '\u200D' ? c : ' ').replace(/(^|\s)[:;=]-?[)(DPp3](?=\s|$)/g, '$1')
    .replace(/[“”„«»"]/g, '').replace(/[‘’]/g, "'").replace(/\s*[—–]\s*/g, (d) => /\s/.test(d) ? ', ' : '-').replace(/\(([^)\n]*)\)/g, ', $1,').replace(/([!?])[!?]+/g, (m) => m.includes('?') ? '?' : '!').replace(/\.{2,}/g, '…')
    .replace(/[^\S\n]+/g, ' ').replace(/ ([,.!?;:।…])/g, '$1').replace(/,(?=\s*[,.!?।…])/g, '').trim();
}
const ABBREVIATION = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|etc|e\.g|i\.e|No|a\.m|p\.m|डॉ|श्री)\.$/i;
/** Sentences, each with its closing sign. A dot inside 3.5 or after "Dr" does not end one. */
export function sentences(text) {
  const out = [];
  for (const line of text.split(/\n+/)) {
    let from = 0; const add = (to) => { const s = line.slice(from, to).trim(); if (/[\p{L}\p{N}]/u.test(s)) out.push(s); from = to; };
    for (const m of line.matchAll(/[.!?।॥…؟。！？]+['")\]]*(?=\s|$|[\u3040-\u9FFF])/gu)) if (!ABBREVIATION.test(line.slice(from, m.index + 1))) add(m.index + m[0].length);
    add(line.length);
  }
  return out;
}
/** Cuts a long sentence at commas (or spaces), so that sound starts soon and no part is too long for a voice. */
function pieces(sentence, max) {
  if (sentence.length <= max) return [sentence];
  const cuts = [...sentence.matchAll(/[,;:،、](?=\s)|\s[-–](?=\s)/g)].map((m) => m.index + 1).filter((i) => i > 25 && i <= max && sentence.length - i > 15);
  const spaces = sentence.lastIndexOf(' ', max), at = cuts.at(-1) ?? (sentence.length > max * 1.5 ? (spaces > 25 ? spaces : max) : 0);
  return at ? [sentence.slice(0, at).trim(), ...pieces(sentence.slice(at).trim(), 200)] : [sentence];
}
const letters = (s) => s.replace(/[^\p{L}\p{M}\p{N}\s,.!?।'-]/gu, ' ').replace(/\s+/g, ' ').trim();

/** A sentence in the signs that its voice knows. */
function readable(text, lang) {
  if (LANGUAGES[lang].engine !== 'tiny') return text.trim();
  if (lang === 'en') return letters(numbers(text, 'en').replace(/\b(?:ha){2,}h?\b/gi, 'ha ha').replace(/\b[A-Z]{4,}\b/g, (w) => /[AEIOU]/.test(w) ? w[0] + w.slice(1).toLowerCase() : w).replace(/([a-z])\1{2,}/gi, '$1$1'));
  const words = hinglish(numbers(text, lang)); // numbers first: "10:30 AM" and "8 GB" need their letters
  return letters(toScript(words, lang)).replace(/\s+([,.!?।])/g, '$1');
}
/** Splits off a stretch in another script: Hindi words in an English sentence, or a long English quote in a Hindi one. */
function runs(text, lang) {
  const other = lang === 'en' ? /[\u0900-\u0D7F][\u0900-\u0D7F\s,!?।]*/g : INDIC[lang] && /[\u0900-\u0D7F]/.test(text) ? /[A-Za-z'’]+(?:[\s,]+[A-Za-z'’]+){4,}[.!?]?/g : null, out = []; let from = 0;
  for (const m of other ? text.matchAll(other) : []) {
    const its = lang === 'en' ? detect(m[0]) : detect(m[0], 'en'); if (its === lang) continue;
    out.push([text.slice(from, m.index), lang], [m[0], its]); from = m.index + m[0].length;
  }
  return [...out, [text.slice(from), lang]];
}
/**
 * plan(text, hint) => [{ text, lang, pause, speed }]: what to say, in order. `pause` is seconds of silence after the part.
 * One reply mostly keeps one voice: a short sentence that could be either language follows the rest of the reply.
 */
export function plan(text, hint = 'en') {
  const all = clean(text), main = detect(all, hint), parts = [];
  sentences(all).forEach((sentence, i) => {
    const end = sentence.at(-1), lang = detect(sentence, main), after = { '?': 0.36, '؟': 0.36, '？': 0.36, '!': 0.28, '！': 0.28, '…': 0.5 }[end] ?? 0.32;
    const cut = pieces(sentence, i ? 200 : 110).flatMap((piece) => runs(piece, lang)).filter(([s]) => /[\p{L}\p{N}]/u.test(s));
    cut.forEach(([piece, lang], k) => {
      let words = readable(piece, lang); if (k === cut.length - 1 && !/[.!?।؟。！？]$/.test(words)) words = words.replace(/[,…\s]+$/, '') + (lang === 'hi' ? '।' : '.'); else if (lang === 'hi') words = words.replace(/\.$/, '।'); // the closing sign shapes the melody if (!/[\p{L}\p{N}]/u.test(words)) return;
      parts.push({ text: words, lang, pause: k < cut.length - 1 ? 0.12 : after, speed: end === '!' ? 1.03 : end === '…' ? 0.94 : 1 });
    });
  });
  if (parts.length) parts.at(-1).pause = 0.08;
  return parts;
}
