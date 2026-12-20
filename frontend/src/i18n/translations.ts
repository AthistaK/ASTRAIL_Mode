import type { LanguageCode } from "../types/v2";

export interface UIStrings {
  brand: string;
  tagline: string;
  greetingPrefix: string;
  sidebar: {
    myJourney: string;
    timeline: string;
    alternatives: string;
    notifications: string;
    simulator: string;
    fogAi: string;
    settings: string;
    help: string;
  };
  nav: {
    dashboard: string;
    upload: string;
    timeline: string;
    risk: string;
    recovery: string;
    chat: string;
    notifications: string;
    language: string;
    profile: string;
  };
  landing: {
    eyebrow: string;
    heroTitle: string;
    heroDesc: string;
    ctaStart: string;
    ctaLogin: string;
    howTitle: string;
    step1: string;
    step1d: string;
    step2: string;
    step2d: string;
    step3: string;
    step3d: string;
    privacyFoot: string;
  };
  auth: {
    title: string;
    subtitle: string;
    signupTab: string;
    loginTab: string;
    phoneLabel: string;
    nameLabel: string;
    sendOtp: string;
    verifyTitle: string;
    verifySub: string;
    verifyBtn: string;
    resendOtp: string;
    changeNumber: string;
    devModeBanner: string;
  };
  tutorial: {
    badge: string;
    skip: string;
    back: string;
    next: string;
    finish: string;
    close: string;
    listen: string;
    progressLabel: string;
    voiceUnavailable: string;
    completeMessage: string;
    steps: Array<{ title: string; body: string }>;
  };
  upload: {
    title: string;
    subtitle: string;
    step1Title: string;
    step2Title: string;
    captureBtn: string;
    uploadBtn: string;
    pasteTab: string;
    imageTab: string;
    parseBtn: string;
    continueBtn: string;
    addAnother: string;
    privacyNote: string;
    supportedFormats: string;
  };
  dashboard: {
    emptyTitle: string;
    emptyDesc: string;
    uploadFirstBtn: string;
    currentJourney: string;
    whyRisky: string;
    viewAlternatives: string;
    speakAlert: string;
    liveUnavailable: string;
    route2D: string;
    route3D: string;
    offlineBadge: string;
    noLiveNote: string;
    checkDetails: string;
    recommendedLabel: string;
  };
  chat: {
    placeholder: string;
    micStart: string;
    micStop: string;
    listening: string;
    stopped: string;
    unavailable: string;
    readAloud: string;
    clearChat: string;
    autoSpeak: string;
  };
  actions: {
    confirmActivate: string;
    save: string;
    saved: string;
    logout: string;
    addTicket: string;
    remove: string;
    compare: string;
    cardView: string;
    reset: string;
    markAllRead: string;
    sendTestAlert: string;
  };
  riskLabels: {
    LOW: string;
    MEDIUM: string;
    HIGH: string;
    MISSED: string;
    UNAVAILABLE: string;
  };
}

export const LANGUAGE_OPTIONS: {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  regionHint: string;
  available: boolean;
}[] = [
  { code: "en", label: "English", nativeLabel: "English", regionHint: "India (Default)", available: true },
  { code: "ta", label: "Tamil", nativeLabel: "தமிழ்", regionHint: "தமிழ்நாடு & புதுச்சேரி", available: true },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", regionHint: "भारत", available: true },
  { code: "te", label: "Telugu", nativeLabel: "తెలుగు", regionHint: "ఆంధ్రప్రదేశ్ & తెలంగాణ", available: true },
];

export const UI_TEXT: Record<LanguageCode, UIStrings> = {
  en: {
    brand: "ASTRAIL",
    tagline: "Predict. Inform. Protect. Recover.",
    greetingPrefix: "Hello",
    sidebar: {
      myJourney: "My Journey",
      timeline: "Journey Timeline",
      alternatives: "Alternative Trains",
      notifications: "Notifications",
      simulator: "What-if Simulator",
      fogAi: "ASTRAIL AI",
      settings: "Settings",
      help: "Take a Tour",
    },
    nav: {
      dashboard: "My Journey",
      upload: "Upload Tickets",
      timeline: "Journey Timeline",
      risk: "What-if Simulator",
      recovery: "Alternative Trains",
      chat: "ASTRAIL AI",
      notifications: "Notifications",
      language: "Language",
      profile: "Settings",
    },
    landing: {
      eyebrow: "Railway Journey Connection Assistant",
      heroTitle: "Know if you will catch your next train.",
      heroDesc:
        "Sign in with your mobile number, upload your connecting train tickets, and get clear delay guidance, alerts in your language, and backup travel options.",
      ctaStart: "Get Started",
      ctaLogin: "Log In",
      howTitle: "How ASTRAIL helps you travel safely",
      step1: "1. Add your tickets",
      step1d: "Upload photos, PDFs, or paste your ticket SMS. Original images are never saved.",
      step2: "2. See your route clearly",
      step2d: "View your confirmed trains and station transfers in an easy 3D journey view.",
      step3: "3. Get simple alerts",
      step3d: "Clear warnings in English, Tamil, Hindi, or Telugu if you might miss a train.",
      privacyFoot: "No advertisements. No ticket photos stored. Built for ordinary railway passengers.",
    },
    auth: {
      title: "Sign in to ASTRAIL",
      subtitle: "Use your +91 Indian mobile number to protect your journey and receive alerts.",
      signupTab: "Get Started",
      loginTab: "Log In",
      phoneLabel: "Indian Mobile Number",
      nameLabel: "Your Name",
      sendOtp: "Send OTP",
      verifyTitle: "Enter verification code",
      verifySub: "Enter the 6-digit code sent to",
      verifyBtn: "Verify & Continue",
      resendOtp: "Resend OTP",
      changeNumber: "Change number",
      devModeBanner: "Development Mode: Real SMS delivery is not configured on this server.",
    },
    tutorial: {
      badge: "Guided Tour",
      skip: "Skip",
      back: "Back",
      next: "Next",
      finish: "Finish",
      close: "Close",
      listen: "Read aloud",
      progressLabel: "Step {current} of {total}",
      voiceUnavailable: "Voice narration for English (en-IN) is unavailable on this browser. Reading text remains available.",
      completeMessage: "Tour complete. You can replay it anytime from Take a Tour in the top navigation.",
      steps: [
        {
          title: "My Journey",
          body: "Start here to upload your train tickets and see your complete journey in one simple place.",
        },
        {
          title: "Your Train Journey",
          body: "Explore your connecting trains and stations on the interactive route view. Tap any station to see its details.",
        },
        {
          title: "Connection Status",
          body: "ASTRAIL checks delays and tells you clearly if you have enough time or might miss your next train.",
        },
        {
          title: "ASTRAIL AI Assistant",
          body: "Have a question? Tap the floating assistant icon at the bottom-right to ask by typing or speaking.",
        },
        {
          title: "Notifications",
          body: "Open Notifications to view important alerts about train delays, connection risks, and preferences.",
        },
        {
          title: "Language and Settings",
          body: "Open Settings anytime to change your language, make text larger, enable high contrast, or update preferences.",
        },
      ],
    },
    upload: {
      title: "Upload your train tickets",
      subtitle: "Upload each train separately, or upload a combined PDF with multiple tickets.",
      step1Title: "Upload your first train ticket.",
      step2Title: "Upload your next train ticket.",
      captureBtn: "Take Photo",
      uploadBtn: "Upload Image or PDF",
      pasteTab: "Paste SMS / Text",
      imageTab: "Photo or PDF Upload",
      parseBtn: "Read Ticket Text",
      continueBtn: "Review & Confirm Journey",
      addAnother: "Add Another Train",
      privacyNote: "Your ticket image is read in memory and immediately deleted. PNR numbers are masked in logs.",
      supportedFormats: "Supports JPG, PNG, WebP, BMP, and PDF (up to 8 MB).",
    },
    dashboard: {
      emptyTitle: "No journey added yet",
      emptyDesc: "Upload your train ticket to see your interactive route, connection times, and helpful alerts.",
      uploadFirstBtn: "Upload Your First Ticket",
      currentJourney: "Your confirmed journey",
      whyRisky: "Why is this risky?",
      viewAlternatives: "Check Alternative Trains",
      speakAlert: "Listen",
      liveUnavailable: "Live train tracking is unavailable — showing your confirmed route.",
      route2D: "Simple View",
      route3D: "3D View",
      offlineBadge: "Saved offline",
      noLiveNote: "Showing your confirmed ticket times. Delays change only when updated or simulated.",
      checkDetails: "See details",
      recommendedLabel: "Recommended next step",
    },
    chat: {
      placeholder: "Ask a question or tap the microphone...",
      micStart: "Speak",
      micStop: "Stop listening",
      listening: "Listening... speak now",
      stopped: "Microphone ready",
      unavailable: "Voice input unavailable in this browser",
      readAloud: "Read aloud",
      clearChat: "Clear chat",
      autoSpeak: "Speak replies",
    },
    actions: {
      confirmActivate: "Confirm & Start Monitoring",
      save: "Save Changes",
      saved: "Saved",
      logout: "Log Out",
      addTicket: "Add Another Train",
      remove: "Remove",
      compare: "Compare Options",
      cardView: "Card View",
      reset: "Reset",
      markAllRead: "Mark All Read",
      sendTestAlert: "Send Test Alert",
    },
    riskLabels: {
      LOW: "Connection looks safe",
      MEDIUM: "Connection needs attention",
      HIGH: "Connection is at risk",
      MISSED: "You may miss your next train",
      UNAVAILABLE: "Live status unavailable",
    },
  },
  ta: {
    brand: "ASTRAIL",
    tagline: "கணிப்பு. தகவல். பாதுகாப்பு. மீட்பு.",
    greetingPrefix: "வணக்கம்",
    sidebar: {
      myJourney: "என் பயணம்",
      timeline: "பயண வரிசை",
      alternatives: "மாற்று ரயில்கள்",
      notifications: "அறிவிப்புகள்",
      simulator: "தாமத சோதனை",
      fogAi: "ASTRAIL AI",
      settings: "அமைப்புகள்",
      help: "சுற்றுலா",
    },
    nav: {
      dashboard: "என் பயணம்",
      upload: "டிக்கெட் பதிவேற்றுக",
      timeline: "பயண வரிசை",
      risk: "தாமத சோதனை",
      recovery: "மாற்று ரயில்கள்",
      chat: "ASTRAIL AI",
      notifications: "அறிவிப்புகள்",
      language: "மொழி",
      profile: "அமைப்புகள்",
    },
    landing: {
      eyebrow: "ரயில் இணைப்பு பாதுகாப்பு உதவியாளர்",
      heroTitle: "உங்கள் அடுத்த ரயிலை பிடிக்க முடியுமா என்று முன்னமே அறிந்து கொள்ளுங்கள்.",
      heroDesc:
        "மொபைல் எண் மூலம் உள்நுழைந்து, டிக்கெட்டுகளைப் பதிவேற்றுங்கள். தாமத எச்சரிக்கைகளையும் மாற்று ரயில் வழிகளையும் எளிமையாகப் பெறுங்கள்.",
      ctaStart: "தொடங்கு",
      ctaLogin: "உள்நுழைக",
      howTitle: "ASTRAIL எப்படி உதவுகிறது",
      step1: "1. டிக்கெட்டைச் சேர்க்கவும்",
      step1d: "புகைப்படம், PDF அல்லது SMS உரையைச் சேர்க்கவும். படங்கள் சேமிக்கப்படாது.",
      step2: "2. பாதையைத் தெளிவாகப் பாருங்கள்",
      step2d: "உங்கள் ரயில்களையும் நிலையங்களையும் எளிமையான 3D காட்சியில் பாருங்கள்.",
      step3: "3. எளிய எச்சரிக்கைகள்",
      step3d: "இணைப்பு ரயில் தவறும் அபாயம் இருந்தால் உங்கள் மொழியில் உடனடி தகவல்.",
      privacyFoot: "விளம்பரங்கள் இல்லை. டிக்கெட் படங்கள் சேமிக்கப்படாது. சாதாரண பயணிகளுக்காக உருவாக்கப்பட்டது.",
    },
    auth: {
      title: "ASTRAIL உள்நுழைவு",
      subtitle: "உங்கள் +91 மொபைல் எண்ணைப் பயன்படுத்தி பாதுகாப்பான எச்சரிக்கைகளைப் பெறுங்கள்.",
      signupTab: "புதிய பதிவு",
      loginTab: "உள்நுழைக",
      phoneLabel: "இந்திய மொபைல் எண்",
      nameLabel: "உங்கள் பெயர்",
      sendOtp: "OTP அனுப்பு",
      verifyTitle: "சரிபார்ப்பு குறியீடு",
      verifySub: "அனுப்பப்பட்ட 6 இலக்க எண்ணை உள்ளிடவும்:",
      verifyBtn: "சரிபார்த்து தொடரவும்",
      resendOtp: "மீண்டும் அனுப்பு",
      changeNumber: "எண்ணை மாற்று",
      devModeBanner: "உருவாக்க முறை: உண்மையான SMS சேவை இணைக்கப்படவில்லை.",
    },
    tutorial: {
      badge: "வழிகாட்டி சுற்றுலா",
      skip: "தவிர்",
      back: "பின்செல்",
      next: "அடுத்து",
      finish: "நிறைவு",
      close: "மூடு",
      listen: "குரலில் கேள்",
      progressLabel: "படி {current} / {total}",
      voiceUnavailable: "இந்த உலாவியில் தமிழ் குரல் வாசிப்பு (ta-IN) கிடைக்கவில்லை. எழுத்து வழிகாட்டி தொடரும்.",
      completeMessage: "சுற்றுலா முடிந்தது. மேலே உள்ள சுற்றுலா பொத்தானில் மீண்டும் பார்க்கலாம்.",
      steps: [
        {
          title: "என் பயணம்",
          body: "உங்கள் ரயில் டிக்கெட்டுகளை இங்கே பதிவேற்றி முழு பயணத்தையும் ஒரே இடத்தில் பார்க்கலாம்.",
        },
        {
          title: "உங்கள் ரயில் பயணம்",
          body: "3D பாதையில் உங்கள் ரயில்களையும் நிலையங்களையும் சுழற்றிப் பார்க்கலாம். எந்த நிலையத்தையும் தொட்டால் விவரம் தெரியும்.",
        },
        {
          title: "இணைப்பு நிலை",
          body: "தாமதம் இருந்தால் அடுத்த ரயிலை பிடிக்க முடியுமா என்பதை எளிமையாகவும் தெளிவாகவும் தெரிவிக்கும்.",
        },
        {
          title: "ASTRAIL AI உதவியாளர்",
          body: "கீழ் வலது மூலையில் உள்ள சிறிய உதவியாளர் சின்னத்தைத் தொட்டு தட்டச்சு செய்தோ பேசியோ கேட்கலாம்.",
        },
        {
          title: "அறிவிப்புகள்",
          body: "ரயில் தாமதம், இணைப்பு ஆபத்து எச்சரிக்கைகள் மற்றும் விருப்பங்களை இங்கே நிர்வகிக்கலாம்.",
        },
        {
          title: "மொழி மற்றும் அமைப்புகள்",
          body: "மொழி, எழுத்து அளவு, அதிக மாறுபாடு மற்றும் அணுகல்தன்மை விருப்பங்களை அமைப்புகளில் எப்போது வேண்டுமானாலும் மாற்றலாம்.",
        },
      ],
    },
    upload: {
      title: "உங்கள் ரயில் டிக்கெட்டுகளைப் பதிவேற்றவும்",
      subtitle: "ஒவ்வொரு டிக்கெட்டையும் தனித்தனியாக அல்லது ஒரே PDF ஆக பதிவேற்றலாம்.",
      step1Title: "உங்கள் முதல் ரயில் டிக்கெட்டைப் பதிவேற்றவும்.",
      step2Title: "உங்கள் அடுத்த ரயில் டிக்கெட்டைப் பதிவேற்றவும்.",
      captureBtn: "புகைப்படம் எடு",
      uploadBtn: "படம் / PDF பதிவேற்று",
      pasteTab: "SMS / உரை ஒட்டு",
      imageTab: "படம் / PDF",
      parseBtn: "டிக்கெட் உரையைப் படி",
      continueBtn: "சரிபார்த்து உறுதிப்படுத்து",
      addAnother: "மற்றொரு ரயிலைச் சேர்",
      privacyNote: "டிக்கெட் படம் சேமிக்கப்படாமல் உடனே அழிக்கப்படும். PNR மறைக்கப்படும்.",
      supportedFormats: "JPG, PNG, WebP, BMP, PDF (அதிகபட்சம் 8 MB).",
    },
    dashboard: {
      emptyTitle: "இன்னும் பயணம் சேர்க்கப்படவில்லை",
      emptyDesc: "உங்கள் பாதையையும் இணைப்பு நேரத்தையும் பார்க்க டிக்கெட்டைப் பதிவேற்றுங்கள்.",
      uploadFirstBtn: "முதல் டிக்கெட்டைப் பதிவேற்று",
      currentJourney: "உறுதிப்படுத்தப்பட்ட பயணம்",
      whyRisky: "இது ஏன் ஆபத்தானது?",
      viewAlternatives: "மாற்று ரயில்களைப் பார்",
      speakAlert: "கேள்",
      liveUnavailable: "நேரடி ரயில் நிலை கிடைக்கவில்லை — உறுதிப்படுத்தப்பட்ட பாதை காட்டப்படுகிறது.",
      route2D: "எளிய காட்சி",
      route3D: "3D காட்சி",
      offlineBadge: "ஆஃப்லைனில் உள்ளது",
      noLiveNote: "உறுதிப்படுத்தப்பட்ட டிக்கெட் நேரங்கள் காட்டப்படுகின்றன.",
      checkDetails: "விவரங்கள்",
      recommendedLabel: "பரிந்துரைக்கப்படும் அடுத்த படி",
    },
    chat: {
      placeholder: "கேள்வியை எழுதுங்கள் அல்லது மைக்கைத் தொடுங்கள்...",
      micStart: "பேசு",
      micStop: "நிறுத்து",
      listening: "கேட்கிறது... இப்போது பேசுங்கள்",
      stopped: "மைக்ரோஃபோன் தயார்",
      unavailable: "இந்த உலாவியில் குரல் உள்ளீடு இல்லை",
      readAloud: "படித்துக் காட்டு",
      clearChat: "அரட்டையை அழி",
      autoSpeak: "பதிலை குரலில் சொல்",
    },
    actions: {
      confirmActivate: "உறுதிப்படுத்தி கண்காணிப்பைத் தொடங்கு",
      save: "சேமி",
      saved: "சேமிக்கப்பட்டது",
      logout: "வெளியேறு",
      addTicket: "மற்றொரு ரயிலைச் சேர்",
      remove: "நீக்கு",
      compare: "ஒப்பிடுக",
      cardView: "அட்டை காட்சி",
      reset: "மீட்டமை",
      markAllRead: "அனைத்தையும் படித்ததாகக் குறி",
      sendTestAlert: "சோதனை எச்சரிக்கை",
    },
    riskLabels: {
      LOW: "இணைப்பு பாதுகாப்பாக உள்ளது",
      MEDIUM: "கவனிக்க வேண்டிய இணைப்பு",
      HIGH: "இணைப்பு ஆபத்தில் உள்ளது",
      MISSED: "அடுத்த ரயில் தவறும் அபாயம்",
      UNAVAILABLE: "நேரடி நிலை கிடைக்கவில்லை",
    },
  },
  hi: {
    brand: "ASTRAIL",
    tagline: "पूर्वानुमान। सूचना। सुरक्षा। रिकवरी।",
    greetingPrefix: "नमस्ते",
    sidebar: {
      myJourney: "मेरी यात्रा",
      timeline: "यात्रा समयरेखा",
      alternatives: "वैकल्पिक ट्रेनें",
      notifications: "सूचनाएं",
      simulator: "देरी परीक्षण",
      fogAi: "ASTRAIL AI",
      settings: "सेटिंग्स",
      help: "टूर करें",
    },
    nav: {
      dashboard: "मेरी यात्रा",
      upload: "टिकट अपलोड",
      timeline: "यात्रा समयरेखा",
      risk: "देरी परीक्षण",
      recovery: "वैकल्पिक ट्रेनें",
      chat: "ASTRAIL AI",
      notifications: "सूचनाएं",
      language: "भाषा",
      profile: "सेटिंग्स",
    },
    landing: {
      eyebrow: "रेलवे यात्रा कनेक्शन सहायक",
      heroTitle: "जानें कि आप अपनी अगली ट्रेन पकड़ पाएंगे या नहीं।",
      heroDesc:
        "अपने मोबाइल नंबर से लॉग इन करें, टिकट अपलोड करें और सरल भाषा में देरी की जानकारी, अलर्ट और वैकल्पिक ट्रेन सुझाव पाएं।",
      ctaStart: "शुरू करें",
      ctaLogin: "लॉग इन",
      howTitle: "ASTRAIL आपकी यात्रा में कैसे मदद करता है",
      step1: "1. टिकट जोड़ें",
      step1d: "फोटो, PDF या SMS टेक्स्ट अपलोड करें। मूल छवि सेव नहीं होती।",
      step2: "2. अपना मार्ग देखें",
      step2d: "अपनी सभी कनेक्टिंग ट्रेनों को आसान 3D दृश्य में देखें।",
      step3: "3. सरल अलर्ट पाएं",
      step3d: "ट्रेन छूटने का जोखिम होने पर आपकी भाषा में स्पष्ट सूचना।",
      privacyFoot: "कोई विज्ञापन नहीं। कोई टिकट फोटो सेव नहीं। हर यात्री के लिए सरल।",
    },
    auth: {
      title: "ASTRAIL में लॉग इन करें",
      subtitle: "अपनी यात्रा सुरक्षित करने के लिए +91 भारतीय मोबाइल नंबर दर्ज करें।",
      signupTab: "शुरू करें",
      loginTab: "लॉग इन",
      phoneLabel: "भारतीय मोबाइल नंबर",
      nameLabel: "आपका नाम",
      sendOtp: "OTP भेजें",
      verifyTitle: "सत्यापन कोड दर्ज करें",
      verifySub: "भेजा गया 6 अंकों का कोड दर्ज करें:",
      verifyBtn: "सत्यापित करें",
      resendOtp: "फिर से भेजें",
      changeNumber: "नंबर बदलें",
      devModeBanner: "डेवलपमेंट मोड: वास्तविक SMS प्रदाता कॉन्फ़िगर नहीं है।",
    },
    tutorial: {
      badge: "निर्देशित टूर",
      skip: "छोड़ें",
      back: "पीछे",
      next: "आगे",
      finish: "समाप्त",
      close: "बंद करें",
      listen: "पढ़कर सुनाएं",
      progressLabel: "चरण {current} / {total}",
      voiceUnavailable: "इस ब्राउज़र में हिन्दी आवाज़ (hi-IN) उपलब्ध नहीं है। आप निर्देश पढ़कर देख सकते हैं।",
      completeMessage: "टूर पूरा हुआ। आप ऊपर दिए गए टूर करें विकल्प से इसे फिर से देख सकते हैं।",
      steps: [
        { title: "मेरी यात्रा", body: "यहां आप अपने ट्रेन टिकट अपलोड करके पूरी यात्रा एक ही जगह देख सकते हैं।" },
        { title: "आपकी ट्रेन यात्रा", body: "इंटरैक्टिव 3D रूट दृश्य में अपनी ट्रेनें और स्टेशन देखें। किसी भी स्टेशन पर टैप करके विवरण देखें।" },
        { title: "कनेक्शन स्थिति", body: "देरी होने पर यह सरल भाषा में बताता है कि अगली ट्रेन पकड़ पाएंगे या नहीं।" },
        { title: "ASTRAIL AI सहायक", body: "नीचे दाईं ओर छोटे सहायक आइकन पर टैप करें और लिखकर या बोलकर प्रश्न पूछें।" },
        { title: "सूचनाएं", body: "देरी की जानकारी, कनेक्शन चेतावनी और अपनी पसंद यहां देखें और बदलें।" },
        { title: "भाषा और सेटिंग्स", body: "भाषा, बड़े अक्षर, हाई कंट्रास्ट और अन्य सुविधाएं सेटिंग्स में कभी भी बदलें।" },
      ],
    },
    upload: {
      title: "अपने ट्रेन टिकट अपलोड करें",
      subtitle: "प्रत्येक टिकट अलग-अलग या एक संयुक्त PDF के रूप में अपलोड करें।",
      step1Title: "अपना पहला ट्रेन टिकट अपलोड करें।",
      step2Title: "अपना अगला ट्रेन टिकट अपलोड करें।",
      captureBtn: "फोटो लें",
      uploadBtn: "फोटो / PDF चुनें",
      pasteTab: "SMS / टेक्स्ट पेस्ट करें",
      imageTab: "फोटो या PDF",
      parseBtn: "टिकट पढ़ें",
      continueBtn: "समीक्षा और पुष्टि करें",
      addAnother: "एक और ट्रेन जोड़ें",
      privacyNote: "टिकट की फोटो मेमोरी में पढ़कर तुरंत हटा दी जाती है। PNR लॉग में छिपाया जाता है।",
      supportedFormats: "JPG, PNG, WebP, BMP और PDF (अधिकतम 8 MB)।",
    },
    dashboard: {
      emptyTitle: "अभी कोई यात्रा नहीं जोड़ी गई",
      emptyDesc: "अपना रूट और कनेक्शन समय देखने के लिए अपना टिकट अपलोड करें।",
      uploadFirstBtn: "पहला टिकट अपलोड करें",
      currentJourney: "आपकी पुष्टि की गई यात्रा",
      whyRisky: "यह जोखिम भरा क्यों है?",
      viewAlternatives: "वैकल्पिक ट्रेनें देखें",
      speakAlert: "सुनें",
      liveUnavailable: "लाइव ट्रेन स्थिति उपलब्ध नहीं है — पुष्टि किया गया रूट दिखाया जा रहा है।",
      route2D: "सरल दृश्य",
      route3D: "3D दृश्य",
      offlineBadge: "ऑफ़लाइन सहेजा गया",
      noLiveNote: "पुष्टि किए गए टिकट समय दिखाए जा रहे हैं।",
      checkDetails: "विवरण देखें",
      recommendedLabel: "सुझाया गया अगला कदम",
    },
    chat: {
      placeholder: "सवाल लिखें या माइक पर टैप करें...",
      micStart: "बोलें",
      micStop: "रोकें",
      listening: "सुन रहे हैं... अब बोलें",
      stopped: "माइक तैयार है",
      unavailable: "इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है",
      readAloud: "पढ़कर सुनाएं",
      clearChat: "चैट साफ करें",
      autoSpeak: "उत्तर सुनाएं",
    },
    actions: {
      confirmActivate: "पुष्टि करें और निगरानी शुरू करें",
      save: "सहेजें",
      saved: "सहेजा गया",
      logout: "लॉग आउट",
      addTicket: "एक और ट्रेन जोड़ें",
      remove: "हटाएं",
      compare: "तुलना करें",
      cardView: "कार्ड दृश्य",
      reset: "रीसेट",
      markAllRead: "सभी पढ़ा मानें",
      sendTestAlert: "टेस्ट अलर्ट भेजें",
    },
    riskLabels: {
      LOW: "कनेक्शन सुरक्षित दिखता है",
      MEDIUM: "कनेक्शन पर ध्यान दें",
      HIGH: "कनेक्शन जोखिम में है",
      MISSED: "अगली ट्रेन छूट सकती है",
      UNAVAILABLE: "लाइव स्थिति उपलब्ध नहीं",
    },
  },
  te: {
    brand: "ASTRAIL",
    tagline: "అంచనా. సమాచారం. భద్రత. రికవరీ.",
    greetingPrefix: "నమస్కారం",
    sidebar: {
      myJourney: "నా ప్రయాణం",
      timeline: "ప్రయాణ టైమ్‌లైన్",
      alternatives: "ప్రత్యామ్నాయ రైళ్లు",
      notifications: "సూచనలు",
      simulator: "ఆలస్యం పరీక్ష",
      fogAi: "ASTRAIL AI",
      settings: "సెట్టింగ్స్",
      help: "టూర్ చూడండి",
    },
    nav: {
      dashboard: "నా ప్రయాణం",
      upload: "టికెట్ అప్‌లోడ్",
      timeline: "ప్రయాణ టైమ్‌లైన్",
      risk: "ఆలస్యం పరీక్ష",
      recovery: "ప్రత్యామ్నాయ రైళ్లు",
      chat: "ASTRAIL AI",
      notifications: "సూచనలు",
      language: "భాష",
      profile: "సెట్టింగ్స్",
    },
    landing: {
      eyebrow: "రైల్వే కనెక్షన్ సహాయకుడు",
      heroTitle: "మీ తదుపరి రైలును అందుకోగలరో లేదో ముందే తెలుసుకోండి.",
      heroDesc:
        "మీ మొబైల్ నంబర్‌తో లాగ్ ఇన్ చేసి, టికెట్లు అప్‌లోడ్ చేయండి. మీ భాషలో స్పష్టమైన హెచ్చరికలు మరియు ప్రత్యామ్నాయ రైలు సూచనలు పొందండి.",
      ctaStart: "ప్రారంభించండి",
      ctaLogin: "లాగ్ ఇన్",
      howTitle: "ASTRAIL మీకు ఎలా సహాయపడుతుంది",
      step1: "1. టికెట్లు జోడించండి",
      step1d: "ఫోటో, PDF లేదా SMS టెక్స్ట్ అప్‌లోడ్ చేయండి. ఫోటో సేవ్ చేయబడదు.",
      step2: "2. మార్గాన్ని స్పష్టంగా చూడండి",
      step2d: "మీ కనెక్టింగ్ రైళ్లను సులభమైన 3D వీక్షణలో చూడండి.",
      step3: "3. సరళమైన అలర్ట్స్",
      step3d: "రైలు మిస్ అయ్యే అవకాశం ఉంటే మీ భాషలో వెంటనే తెలియజేస్తుంది.",
      privacyFoot: "ప్రకటనలు లేవు. టికెట్ ఫోటోలు సేవ్ చేయబడవు. ప్రతి ప్రయాణికుడి కోసం సులభంగా.",
    },
    auth: {
      title: "ASTRAIL లాగ్ ఇన్",
      subtitle: "మీ ప్రయాణాన్ని రక్షించుకోవడానికి +91 మొబైల్ నంబర్ నమోదు చేయండి.",
      signupTab: "ప్రారంభించండి",
      loginTab: "లాగ్ ఇన్",
      phoneLabel: "భారతీయ మొబైల్ నంబర్",
      nameLabel: "మీ పేరు",
      sendOtp: "OTP పంపండి",
      verifyTitle: "ధృవీకరణ కోడ్",
      verifySub: "పంపిన 6 అంకెల కోడ్ నమోదు చేయండి:",
      verifyBtn: "ధృవీకరించండి",
      resendOtp: "మళ్లీ పంపండి",
      changeNumber: "నంబర్ మార్చండి",
      devModeBanner: "డెవలప్‌మెంట్ మోడ్: నిజమైన SMS సేవ కనెక్ట్ కాలేదు.",
    },
    tutorial: {
      badge: "గైడెడ్ టూర్",
      skip: "వదిలేయండి",
      back: "వెనుకకు",
      next: "తర్వాత",
      finish: "పూర్తి",
      close: "మూసివేయండి",
      listen: "చదివి వినిపించు",
      progressLabel: "దశ {current} / {total}",
      voiceUnavailable: "ఈ బ్రౌజర్‌లో తెలుగు వాయిస్ (te-IN) అందుబాటులో లేదు. దయచేసి తెలుగు పాఠ్యాన్ని చదవండి.",
      completeMessage: "టూర్ పూర్తయింది. పైనున్న టూర్ చూడండి బటన్ ద్వారా ఎప్పుడైనా మళ్లీ చూడవచ్చు.",
      steps: [
        { title: "నా ప్రయాణం", body: "ఇక్కడ మీ రైలు టికెట్లు అప్‌లోడ్ చేసి పూర్తి ప్రయాణాన్ని ఒకే చోట చూడవచ్చు." },
        { title: "మీ రైలు ప్రయాణం", body: "ఇంటరాక్టివ్ 3D మార్గంలో మీ రైళ్లు మరియు స్టేషన్లను చూడవచ్చు. ఏ స్టేషన్‌పై నొక్కినా వివరాలు కనిపిస్తాయి." },
        { title: "కనెక్షన్ స్థితి", body: "ఆలస్యం అయితే తదుపరి రైలు అందుకోగలరో లేదో సులభమైన భాషలో చెబుతుంది." },
        { title: "ASTRAIL AI సహాయకుడు", body: "దిగువ కుడి మూలలో ఉన్న చిన్న సహాయక చిహ్నాన్ని నొక్కి టైప్ చేసి లేదా మాట్లాడి అడగవచ్చు." },
        { title: "సూచనలు", body: "రైలు ఆలస్యం, కనెక్షన్ హెచ్చరికలు మరియు ప్రాధాన్యతలను ఇక్కడ నిర్వహించవచ్చు." },
        { title: "భాష మరియు సెట్టింగ్స్", body: "భాష, పెద్ద అక్షరాలు, హై కాంట్రాస్ట్ మరియు సెట్టింగ్స్‌ను ఎప్పుడైనా మార్చవచ్చు." },
      ],
    },
    upload: {
      title: "మీ రైలు టికెట్లను అప్‌లోడ్ చేయండి",
      subtitle: "ప్రతి టికెట్‌ను విడిగా లేదా కలిపి ఉన్న PDF గా అప్‌లోడ్ చేయండి.",
      step1Title: "మీ మొదటి రైలు టికెట్‌ను అప్‌లోడ్ చేయండి.",
      step2Title: "మీ తదుపరి రైలు టికెట్‌ను అప్‌లోడ్ చేయండి.",
      captureBtn: "ఫోటో తీయండి",
      uploadBtn: "ఫోటో / PDF ఎంచుకోండి",
      pasteTab: "SMS / టెక్స్ట్ పేస్ట్ చేయండి",
      imageTab: "ఫోటో లేదా PDF",
      parseBtn: "టికెట్ చదవండి",
      continueBtn: "సమీక్షించి నిర్ధారించండి",
      addAnother: "మరో రైలు జోడించండి",
      privacyNote: "టికెట్ చిత్రం మెమరీలో మాత్రమే చదివి వెంటనే తొలగించబడుతుంది. PNR మాస్క్ చేయబడుతుంది.",
      supportedFormats: "JPG, PNG, WebP, BMP మరియు PDF (గరిష్టంగా 8 MB).",
    },
    dashboard: {
      emptyTitle: "ఇంకా ఏ ప్రయాణం జోడించలేదు",
      emptyDesc: "మీ మార్గం మరియు కనెక్షన్ సమయాలు చూడటానికి టికెట్ అప్‌లోడ్ చేయండి.",
      uploadFirstBtn: "మొదటి టికెట్ అప్‌లోడ్ చేయండి",
      currentJourney: "నిర్ధారించిన ప్రయాణం",
      whyRisky: "ఇది ఎందుకు ప్రమాదకరం?",
      viewAlternatives: "ప్రత్యామ్నాయ రైళ్లు చూడండి",
      speakAlert: "వినండి",
      liveUnavailable: "లైవ్ రైలు స్థితి అందుబాటులో లేదు — నిర్ధారించిన మార్గం చూపబడుతోంది.",
      route2D: "సులభ వీక్షణ",
      route3D: "3D వీక్షణ",
      offlineBadge: "ఆఫ్‌లైన్‌లో సేవ్ చేయబడింది",
      noLiveNote: "మీ నిర్ధారించిన టికెట్ సమయాలు చూపబడుతున్నాయి.",
      checkDetails: "వివరాలు",
      recommendedLabel: "సూచించిన తదుపరి చర్య",
    },
    chat: {
      placeholder: "ప్రశ్న రాయండి లేదా మైక్ నొక్కండి...",
      micStart: "మాట్లాడండి",
      micStop: "ఆపండి",
      listening: "వింటోంది... ఇప్పుడు మాట్లాడండి",
      stopped: "మైక్ సిద్ధంగా ఉంది",
      unavailable: "ఈ బ్రౌజర్‌లో వాయిస్ ఇన్‌పుట్ లేదు",
      readAloud: "చదివి వినిపించు",
      clearChat: "చాట్ క్లియర్ చేయండి",
      autoSpeak: "సమాధానాలు వినిపించు",
    },
    actions: {
      confirmActivate: "నిర్ధారించి పర్యవేక్షణ ప్రారంభించండి",
      save: "సేవ్",
      saved: "సేవ్ చేయబడింది",
      logout: "లాగ్ అవుట్",
      addTicket: "మరో రైలు జోడించండి",
      remove: "తొలగించు",
      compare: "పోల్చండి",
      cardView: "కార్డ్ వీక్షణ",
      reset: "రీసెట్",
      markAllRead: "అన్నీ చదివినట్లు గుర్తించు",
      sendTestAlert: "టెస్ట్ అలర్ట్ పంపండి",
    },
    riskLabels: {
      LOW: "కనెక్షన్ సురక్షితంగా ఉంది",
      MEDIUM: "కనెక్షన్ గమనించాలి",
      HIGH: "కనెక్షన్ ప్రమాదంలో ఉంది",
      MISSED: "తదుపరి రైలు మిస్ కావచ్చు",
      UNAVAILABLE: "లైవ్ స్థితి అందుబాటులో లేదు",
    },
  },
};

export const TRANSLATIONS = {
  en: {
    brand: UI_TEXT.en.brand,
    tagline: UI_TEXT.en.tagline,
    heroTitle: "Your Journey, Our Priority",
    heroSubtitle: "Plan. Predict. Travel Safe.",
    greetingPrefix: UI_TEXT.en.greetingPrefix,
    nav: { overview: "Overview", details: "Journey", risk: "Risk", recovery: "Recovery", settings: "Settings" },
    cards: { connectionRisk: "Connection Risk", smartSuggestion: "Smart Suggestion", yourRoute: "Your Route", viewAlternatives: "View Alternatives", simulateDelay: "Simulate Delay", remainingBuffer: "Remaining buffer" },
  },
  ta: {
    brand: UI_TEXT.ta.brand,
    tagline: UI_TEXT.ta.tagline,
    heroTitle: "Your Journey, Our Priority",
    heroSubtitle: "Plan. Predict. Travel Safe.",
    greetingPrefix: UI_TEXT.ta.greetingPrefix,
    nav: { overview: "முகப்பு", details: "பயணம்", risk: "ஆபத்து", recovery: "மாற்று", settings: "அமைப்புகள்" },
    cards: { connectionRisk: "இணைப்பு ஆபத்து", smartSuggestion: "பரிந்துரை", yourRoute: "உங்கள் பாதை", viewAlternatives: "மாற்று ரயில்கள்", simulateDelay: "தாமத சோதனை", remainingBuffer: "மீதமுள்ள நேரம்" },
  },
  hi: {
    brand: UI_TEXT.hi.brand,
    tagline: UI_TEXT.hi.tagline,
    heroTitle: "Your Journey, Our Priority",
    heroSubtitle: "Plan. Predict. Travel Safe.",
    greetingPrefix: UI_TEXT.hi.greetingPrefix,
    nav: { overview: "सारांश", details: "यात्रा", risk: "जोखिम", recovery: "रिकवरी", settings: "सेटिंग्स" },
    cards: { connectionRisk: "कनेक्शन जोखिम", smartSuggestion: "स्मार्ट सुझाव", yourRoute: "आपका मार्ग", viewAlternatives: "वैकल्पिक ट्रेनें", simulateDelay: "देरी परीक्षण", remainingBuffer: "शेष समय" },
  },
  te: {
    brand: UI_TEXT.te.brand,
    tagline: UI_TEXT.te.tagline,
    heroTitle: "Your Journey, Our Priority",
    heroSubtitle: "Plan. Predict. Travel Safe.",
    greetingPrefix: UI_TEXT.te.greetingPrefix,
    nav: { overview: "సారాంశం", details: "ప్రయాణం", risk: "ప్రమాదం", recovery: "రికవరీ", settings: "సెట్టింగ్స్" },
    cards: { connectionRisk: "కనెక్షన్ ప్రమాదం", smartSuggestion: "సూచన", yourRoute: "మీ మార్గం", viewAlternatives: "ప్రత్యామ్నాయాలు", simulateDelay: "ఆలస్యం పరీక్ష", remainingBuffer: "మిగిలిన సమయం" },
  },
};
