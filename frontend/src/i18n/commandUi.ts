import type { LanguageCode } from "../types/v2";

export interface CommandUiStrings {
  landing: {
    home: string;
    features: string;
    about: string;
    getStarted: string;
    explore: string;
    close: string;
    heroTitle: string;
    heroDesc: string;
    tagline: string;
    featuresEyebrow: string;
    featuresHeading: string;
    aboutEyebrow: string;
    aboutHeading: string;
    aboutBody1: string;
    aboutBody2: string;
    items: {
      protection: [string, string];
      twin3d: [string, string];
      alerts: [string, string];
      platform: [string, string];
      recovery: [string, string];
    };
  };
  overview: {
    exploreTrainStatus: string;
    manageTickets: string;
    simulatedBadge: string;
    livePendingBadge: string;
    onTime: string;
    delayedBy: string;
    overallProgress: string;
  };
  cmd: {
    liveSim: string;
    arrived: string;
    paused: string;
    followTrain: string;
    freeCam: string;
    focusSource: string;
    focusConnecting: string;
    resetView: string;
    zoomIn: string;
    zoomOut: string;
    pauseView: string;
    resumeView: string;
    routeTimeline: string;
    complete: string;
    done: string;
    current: string;
    next: string;
    transfer: string;
    dest: string;
    sched: string;
    pred: string;
    dep: string;
    tabs: {
      connection: string;
      transfer: string;
      alerts: string;
      recovery: string;
    };
    riskTitles: {
      LOW: string;
      MODERATE: string;
      HIGH: string;
      CRITICAL: string;
    };
    available: string;
    walkTime: string;
    buffer: string;
    arrivalPlatform: string;
    departurePlatform: string;
    estWalkNote: string;
    platformChanged: string;
    noAlerts: string;
    noRecoveryTitle: string;
    noRecoveryDesc: string;
    manageUpdates: string;
    journeyStatus: string;
    progress: string;
    predictedArrival: string;
    sourceTrain: string;
    connectingTrain: string;
  };
}

const EN: CommandUiStrings = {
  landing: {
    home: "Home",
    features: "Features",
    about: "About",
    getStarted: "Get Started",
    explore: "Explore ASTRAIL",
    close: "Close",
    heroTitle: "Travel with Confidence.",
    heroDesc:
      "Your intelligent railway journey companion. Stay informed, protect your connections, and travel with peace of mind.",
    tagline: "Predict · Inform · Protect · Recover",
    featuresEyebrow: "Explore ASTRAIL",
    featuresHeading: "Built to protect every connecting journey.",
    aboutEyebrow: "About ASTRAIL",
    aboutHeading: "Calm, honest railway journey intelligence.",
    aboutBody1:
      "ASTRAIL helps passengers travelling with connecting train tickets stay ahead of delays, platform changes, and tight transfer windows using clear, everyday language.",
    aboutBody2:
      "Uploaded ticket images are processed strictly in memory and never retained. Live railway feeds and external SMS delivery are clearly separated from simulated scenarios. Supports English, Tamil, Hindi, and Telugu.",
    items: {
      protection: ["Connection Protection", "Compares arrival times, delays, and transfer walking time automatically."],
      twin3d: ["Interactive 3D Journey", "Follow both connecting legs with smooth movement and station progress."],
      alerts: ["Automatic Alerts", "Receive timely confirmations, delay alerts, and connection warnings."],
      platform: ["Platform Guidance", "Spot platform changes quickly and understand your remaining buffer."],
      recovery: ["Recovery Options", "Review practical onward suggestions whenever a connection is at risk."],
    },
  },
  overview: {
    exploreTrainStatus: "Explore Train Status",
    manageTickets: "Manage Tickets",
    simulatedBadge: "Simulated",
    livePendingBadge: "Live Pending",
    onTime: "On time",
    delayedBy: "Delayed",
    overallProgress: "Journey Progress",
  },
  cmd: {
    liveSim: "LIVE SIMULATION",
    arrived: "ARRIVED",
    paused: "PAUSED",
    followTrain: "Follow",
    freeCam: "Free",
    focusSource: "Source Train",
    focusConnecting: "Connecting",
    resetView: "Reset View",
    zoomIn: "Zoom In",
    zoomOut: "Zoom Out",
    pauseView: "Pause View",
    resumeView: "Resume View",
    routeTimeline: "Route Timeline",
    complete: "complete",
    done: "Done",
    current: "Current",
    next: "Next",
    transfer: "Transfer",
    dest: "Dest.",
    sched: "Sched.",
    pred: "Pred.",
    dep: "Dep.",
    tabs: {
      connection: "Connection",
      transfer: "Transfer",
      alerts: "Alerts",
      recovery: "Recovery",
    },
    riskTitles: {
      LOW: "Comfortable connection",
      MODERATE: "Watch transfer time",
      HIGH: "Tight connection",
      CRITICAL: "Connection at risk",
    },
    available: "Available",
    walkTime: "Walk Time",
    buffer: "Buffer",
    arrivalPlatform: "Arrival",
    departurePlatform: "Departure",
    estWalkNote: "Estimated walking time",
    platformChanged: "Platform updated",
    noAlerts: "Automatic alerts will appear here as your journey progresses.",
    noRecoveryTitle: "No recovery action needed",
    noRecoveryDesc: "Alternative routes appear automatically if your connection becomes risky.",
    manageUpdates: "Manage Updates",
    journeyStatus: "Train Status",
    progress: "Progress",
    predictedArrival: "Predicted Arrival",
    sourceTrain: "Source",
    connectingTrain: "Connecting",
  },
};

const TA: CommandUiStrings = {
  landing: {
    home: "முகப்பு",
    features: "அம்சங்கள்",
    about: "பற்றி",
    getStarted: "தொடங்குக",
    explore: "ASTRAIL அறிக",
    close: "மூடு",
    heroTitle: "நம்பிக்கையுடன் பயணம் செய்யுங்கள்.",
    heroDesc:
      "உங்கள் புத்திசாலித்தனமான ரயில் பயண துணைவன். உடனுக்குடன் தகவல்களைப் பெறுங்கள், இணைப்பு ரயில்களைப் பாதுகாக்கவும், நிம்மதியாகப் பயணிக்கவும்.",
    tagline: "கணிப்பு · தகவல் · பாதுகாப்பு · மீட்பு",
    featuresEyebrow: "ASTRAIL அம்சங்கள்",
    featuresHeading: "ஒவ்வொரு இணைப்பு பயணத்தையும் பாதுகாக்க உருவாக்கப்பட்டது.",
    aboutEyebrow: "ASTRAIL பற்றி",
    aboutHeading: "தெளிவான, நம்பகமான ரயில் பயண உதவி.",
    aboutBody1:
      "இணைப்பு ரயில் டிக்கெட்டுகளில் பயணிக்கும் பயணிகளுக்கு தாமதங்கள், நடைமேடை மாற்றங்கள் மற்றும் மாறுதல் நேரத்தை எளிய மொழியில் முன்கூட்டியே தெரிவிக்கிறது.",
    aboutBody2:
      "பதிவேற்றப்படும் டிக்கெட் படங்கள் நினைவகத்தில் மட்டுமே செயலாக்கப்பட்டு உடனே நீக்கப்படுகின்றன. நேரடி தகவல்கள் மற்றும் உருவகப்படுத்துதல் தகவல்கள் தெளிவாகப் பிரிக்கப்பட்டுள்ளன. தமிழ், ஆங்கிலம், இந்தி மற்றும் தெலுங்கு மொழிகள் ஆதரிக்கப்படுகின்றன.",
    items: {
      protection: ["இணைப்பு பாதுகாப்பு", "வருகை நேரம், தாமதம் மற்றும் நடக்கும் நேரத்தைத் தானாகக் கணக்கிடும்."],
      twin3d: ["3D பயணக் காட்சி", "இரு ரயில்களின் இயக்கத்தையும் நிலைய முன்னேற்றத்தையும் 3D-இல் காணலாம்."],
      alerts: ["தானியங்கி எச்சரிக்கைகள்", "உறுதிப்படுத்தல், தாமதம் மற்றும் இணைப்பு எச்சரிக்கைகளை உடனே பெறுங்கள்."],
      platform: ["நடைமேடை வழிகாட்டுதல்", "நடைமேடை மாற்றங்களை உடனே அறிந்து மாறுதல் நேரத்தைப் புரிந்து கொள்ளலாம்."],
      recovery: ["மாற்று பயண வழிகள்", "இணைப்பு ஆபத்தில் இருக்கும்போது பாதுகாப்பான மாற்று விருப்பங்களைப் பாருங்கள்."],
    },
  },
  overview: {
    exploreTrainStatus: "ரயில் நிலையைப் பார்க்க",
    manageTickets: "டிக்கெட்டுகள்",
    simulatedBadge: "உருவகப்படுத்துதல்",
    livePendingBadge: "நேரடி தகவல் இல்லை",
    onTime: "சரியான நேரம்",
    delayedBy: "தாமதம்",
    overallProgress: "பயண முன்னேற்றம்",
  },
  cmd: {
    liveSim: "நேரடி உருவகப்படுத்துதல்",
    arrived: "சென்றடைந்தது",
    paused: "இடைநிறுத்தம்",
    followTrain: "பின்தொடர்",
    freeCam: "சுதந்திரம்",
    focusSource: "முதல் ரயில்",
    focusConnecting: "இணைப்பு ரயில்",
    resetView: "மீட்டமை",
    zoomIn: "பெரிதாக்கு",
    zoomOut: "சிறிதாக்கு",
    pauseView: "காட்சியை நிறுத்து",
    resumeView: "காட்சியை தொடர்",
    routeTimeline: "பாதை காலவரிசை",
    complete: "நிறைவு",
    done: "முடிந்தது",
    current: "தற்போது",
    next: "அடுத்து",
    transfer: "மாற்றம்",
    dest: "இலக்கு",
    sched: "திட்டமிட்ட",
    pred: "கணிப்பு",
    dep: "புறப்பாடு",
    tabs: {
      connection: "இணைப்பு",
      transfer: "மாறுதல்",
      alerts: "அறிவிப்பு",
      recovery: "மாற்று",
    },
    riskTitles: {
      LOW: "பாதுகாப்பான இணைப்பு",
      MODERATE: "நேரத்தைக் கவனிக்கவும்",
      HIGH: "குறுகிய இணைப்பு நேரம்",
      CRITICAL: "இணைப்பு ஆபத்தில் உள்ளது",
    },
    available: "உள்ள நேரம்",
    walkTime: "நடை நேரம்",
    buffer: "இடைவெளி",
    arrivalPlatform: "வருகை",
    departurePlatform: "புறப்பாடு",
    estWalkNote: "மதிப்பிடப்பட்ட நடை நேரம்",
    platformChanged: "நடைமேடை மாற்றப்பட்டது",
    noAlerts: "பயண முன்னேற்றத்தின்போது தானியங்கி அறிவிப்புகள் இங்கே தோன்றும்.",
    noRecoveryTitle: "மாற்று நடவடிக்கை தேவையில்லை",
    noRecoveryDesc: "இணைப்பு ஆபத்தில் இருந்தால் மாற்று ரயில்கள் இங்கே தோன்றும்.",
    manageUpdates: "புதுப்பிப்புகள்",
    journeyStatus: "ரயில் நிலை",
    progress: "முன்னேற்றம்",
    predictedArrival: "கணிக்கப்பட்ட வருகை",
    sourceTrain: "முதல் ரயில்",
    connectingTrain: "இணைப்பு ரயில்",
  },
};

const HI: CommandUiStrings = {
  landing: {
    home: "होम",
    features: "विशेषताएँ",
    about: "परिचय",
    getStarted: "शुरू करें",
    explore: "ASTRAIL जानें",
    close: "बंद करें",
    heroTitle: "आत्मविश्वास के साथ यात्रा करें।",
    heroDesc: "आपका स्मार्ट रेल यात्रा साथी। समय पर अपडेट पाएँ, अपना कनेक्शन सुरक्षित रखें और निश्चिंत यात्रा करें।",
    tagline: "पूर्वानुमान · सूचना · सुरक्षा · रिकवरी",
    featuresEyebrow: "ASTRAIL विशेषताएँ",
    featuresHeading: "हर कनेक्टिंग यात्रा की सुरक्षा के लिए निर्मित।",
    aboutEyebrow: "ASTRAIL के बारे में",
    aboutHeading: "स्पष्ट और भरोसेमंद रेल यात्रा सहायता।",
    aboutBody1: "ASTRAIL दो टिकटों पर यात्रा करने वाले यात्रियों को देरी, प्लेटफॉर्म बदलाव और ट्रांसफर समय की जानकारी सरल भाषा में पहले से देता है।",
    aboutBody2: "अपलोड की गई टिकट छवियाँ केवल मेमोरी में प्रोसेस होकर हटा दी जाती हैं। लाइव डेटा और सिमुलेशन अलग रखे जाते हैं। अंग्रेज़ी, तमिल, हिंदी और तेलुगु समर्थित हैं।",
    items: {
      protection: ["कनेक्शन सुरक्षा", "आगमन समय, देरी और पैदल समय की अपने-आप तुलना करता है।"],
      twin3d: ["इंटरैक्टिव 3D यात्रा", "दोनों ट्रेनों और स्टेशन प्रगति को 3D में देखें।"],
      alerts: ["स्वचालित अलर्ट", "पुष्टि, देरी और कनेक्शन चेतावनी समय पर पाएँ।"],
      platform: ["प्लेटफॉर्म मार्गदर्शन", "प्लेटफॉर्म बदलाव तुरंत पहचानें।"],
      recovery: ["रिकवरी विकल्प", "कनेक्शन जोखिम में होने पर वैकल्पिक सुझाव देखें।"],
    },
  },
  overview: {
    exploreTrainStatus: "ट्रेन स्थिति देखें",
    manageTickets: "टिकट प्रबंधित करें",
    simulatedBadge: "सिमुलेटेड",
    livePendingBadge: "लाइव उपलब्ध नहीं",
    onTime: "समय पर",
    delayedBy: "देरी",
    overallProgress: "यात्रा प्रगति",
  },
  cmd: {
    liveSim: "लाइव सिमुलेशन",
    arrived: "पहुँच गई",
    paused: "रुका हुआ",
    followTrain: "फ़ॉलो करें",
    freeCam: "फ्री कैमरा",
    focusSource: "पहली ट्रेन",
    focusConnecting: "कनेक्टिंग",
    resetView: "रीसेट",
    zoomIn: "ज़ूम इन",
    zoomOut: "ज़ूम आउट",
    pauseView: "दृश्य रोकें",
    resumeView: "दृश्य शुरू करें",
    routeTimeline: "मार्ग समयरेखा",
    complete: "पूर्ण",
    done: "पूर्ण",
    current: "वर्तमान",
    next: "अगला",
    transfer: "ट्रांसफर",
    dest: "गंतव्य",
    sched: "निर्धारित",
    pred: "अनुमानित",
    dep: "प्रस्थान",
    tabs: { connection: "कनेक्शन", transfer: "ट्रांसफर", alerts: "अलर्ट", recovery: "रिकवरी" },
    riskTitles: {
      LOW: "सुरक्षित कनेक्शन",
      MODERATE: "समय पर ध्यान दें",
      HIGH: "कम ट्रांसफर समय",
      CRITICAL: "कनेक्शन जोखिम में",
    },
    available: "उपलब्ध",
    walkTime: "पैदल समय",
    buffer: "बफ़र",
    arrivalPlatform: "आगमन",
    departurePlatform: "प्रस्थान",
    estWalkNote: "अनुमानित पैदल समय",
    platformChanged: "प्लेटफॉर्म बदला",
    noAlerts: "यात्रा आगे बढ़ने पर अलर्ट यहाँ दिखेंगे।",
    noRecoveryTitle: "रिकवरी की आवश्यकता नहीं",
    noRecoveryDesc: "जोखिम बढ़ने पर वैकल्पिक ट्रेनें यहाँ दिखेंगी।",
    manageUpdates: "अपडेट प्रबंधन",
    journeyStatus: "ट्रेन स्थिति",
    progress: "प्रगति",
    predictedArrival: "अनुमानित आगमन",
    sourceTrain: "पहली ट्रेन",
    connectingTrain: "कनेक्टिंग ट्रेन",
  },
};

const TE: CommandUiStrings = {
  landing: {
    home: "హోమ్",
    features: "ఫీచర్లు",
    about: "గురించి",
    getStarted: "ప్రారంభించండి",
    explore: "ASTRAIL చూడండి",
    close: "మూసివేయి",
    heroTitle: "నమ్మకంతో ప్రయాణం చేయండి.",
    heroDesc: "మీ స్మార్ట్ రైలు ప్రయాణ సహాయకుడు. ఎప్పటికప్పుడు సమాచారం పొందండి, కనెక్టింగ్ రైళ్లను కాపాడుకోండి.",
    tagline: "అంచనా · సమాచారం · రక్షణ · రికవరీ",
    featuresEyebrow: "ASTRAIL ఫీచర్లు",
    featuresHeading: "ప్రతి కనెక్టింగ్ ప్రయాణాన్ని రక్షించేందుకు రూపొందించబడింది.",
    aboutEyebrow: "ASTRAIL గురించి",
    aboutHeading: "స్పష్టమైన మరియు నమ్మకమైన రైలు సహాయం.",
    aboutBody1: "రెండు టికెట్లపై ప్రయాణించే ప్రయాణికులకు ఆలస్యాలు, ప్లాట్‌ఫారమ్ మార్పులు మరియు బదిలీ సమయాన్ని సులభంగా తెలియజేస్తుంది.",
    aboutBody2: "టికెట్ చిత్రాలు మెమొరీలో మాత్రమే ప్రాసెస్ చేయబడి వెంటనే తొలగించబడతాయి. లైవ్ డేటా మరియు సిమ్యులేషన్ విడిగా ఉంటాయి. తెలుగు, తమిళం, హిందీ, ఇంగ్లీష్ అందుబాటులో ఉన్నాయి.",
    items: {
      protection: ["కనెక్షన్ రక్షణ", "రాక సమయం, ఆలస్యం మరియు నడక సమయాన్ని పోల్చుతుంది."],
      twin3d: ["ఇంటరాక్టివ్ 3D ప్రయాణం", "రెండు రైళ్ల కదలికను 3Dలో చూడండి."],
      alerts: ["ఆటోమేటిక్ అలర్ట్‌లు", "ఆలస్యం మరియు కనెక్షన్ హెచ్చరికలను పొందండి."],
      platform: ["ప్లాట్‌ఫారమ్ మార్గదర్శనం", "ప్లాట్‌ఫారమ్ మార్పులను వెంటనే గుర్తించండి."],
      recovery: ["రికవరీ ఎంపికలు", "కనెక్షన్ ప్రమాదంలో ఉన్నప్పుడు ప్రత్యామ్నాయాలు చూడండి."],
    },
  },
  overview: {
    exploreTrainStatus: "రైలు స్థితిని చూడండి",
    manageTickets: "టికెట్లు నిర్వహించండి",
    simulatedBadge: "సిమ్యులేటెడ్",
    livePendingBadge: "లైవ్ అందుబాటులో లేదు",
    onTime: "సమయానికి",
    delayedBy: "ఆలస్యం",
    overallProgress: "ప్రయాణ పురోగతి",
  },
  cmd: {
    liveSim: "లైవ్ సిమ్యులేషన్",
    arrived: "చేరుకుంది",
    paused: "ఆపివేయబడింది",
    followTrain: "అనుసరించు",
    freeCam: "ఫ్రీ కెమెరా",
    focusSource: "మొదటి రైలు",
    focusConnecting: "కనెక్టింగ్",
    resetView: "రీసెట్",
    zoomIn: "జూమ్ ఇన్",
    zoomOut: "జూమ్ అవుట్",
    pauseView: "వీక్షణ ఆపు",
    resumeView: "వీక్షణ కొనసాగించు",
    routeTimeline: "మార్గ టైమ్‌లైన్",
    complete: "పూర్తి",
    done: "పూర్తి",
    current: "ప్రస్తుతం",
    next: "తదుపరి",
    transfer: "బదిలీ",
    dest: "గమ్యం",
    sched: "షెడ్యూల్",
    pred: "అంచనా",
    dep: "బయలుదేరు",
    tabs: { connection: "కనెక్షన్", transfer: "బదిలీ", alerts: "అలర్ట్‌లు", recovery: "రికవరీ" },
    riskTitles: {
      LOW: "సురక్షిత కనెక్షన్",
      MODERATE: "సమయాన్ని గమనించండి",
      HIGH: "తక్కువ బదిలీ సమయం",
      CRITICAL: "కనెక్షన్ ప్రమాదంలో",
    },
    available: "లభ్యమయ్యే సమయం",
    walkTime: "నడక సమయం",
    buffer: "బఫర్",
    arrivalPlatform: "రాక",
    departurePlatform: "బయలుదేరు",
    estWalkNote: "అంచనా నడక సమయం",
    platformChanged: "ప్లాట్‌ఫారమ్ మారింది",
    noAlerts: "ప్రయాణ సమయంలో అలర్ట్‌లు ఇక్కడ కనిపిస్తాయి.",
    noRecoveryTitle: "రికవరీ అవసరం లేదు",
    noRecoveryDesc: "ప్రమాదం పెరిగితే ప్రత్యామ్నాయ మార్గాలు కనిపిస్తాయి.",
    manageUpdates: "అప్‌డేట్‌లు",
    journeyStatus: "రైలు స్థితి",
    progress: "పురోగతి",
    predictedArrival: "అంచనా రాక",
    sourceTrain: "మొదటి రైలు",
    connectingTrain: "కనెక్టింగ్ రైలు",
  },
};

export const COMMAND_UI: Record<LanguageCode, CommandUiStrings> = {
  en: EN,
  ta: TA,
  hi: HI,
  te: TE,
};
