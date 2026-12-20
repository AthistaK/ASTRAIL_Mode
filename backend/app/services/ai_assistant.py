"""ASTRAIL AI – Context-aware passenger journey assistant.

Security & Honesty Guarantees:
- Never receives or exposes sensitive passenger PII (phone number, PNR, auth tokens).
- Answers strictly from the selected journey's structured status and calculations.
- Clearly identifies simulated/demo vs user-entered data.
- Responds naturally in English, Tamil, Hindi, or Telugu.
"""

from typing import Any, Dict, List


SUGGESTIONS: Dict[str, List[str]] = {
    "en": [
        "Will I catch my connecting train?",
        "Why is my connection at risk?",
        "How much transfer time do I have?",
        "What should I do if my train is delayed?",
        "Are there alternative trains?",
        "Explain my journey in Tamil",
    ],
    "ta": [
        "என் இணைப்பு ரயிலை நான் பிடிக்க முடியுமா?",
        "ஏன் என் இணைப்பு ஆபத்தில் உள்ளது?",
        "எனக்கு எவ்வளவு மாற்றும் நேரம் உள்ளது?",
        "மாற்று ரயில்கள் உள்ளதா?",
    ],
    "hi": [
        "क्या मैं अपनी कनेक्टिंग ट्रेन पकड़ पाऊंगा?",
        "मेरा कनेक्शन जोखिम में क्यों है?",
        "मेरे पास कितना ट्रांसफर समय है?",
        "क्या वैकल्पिक ट्रेनें उपलब्ध हैं?",
    ],
    "te": [
        "నేను నా కనెక్టింగ్ రైలును అందుకోగలనా?",
        "నా కనెక్షన్ ఎందుకు ప్రమాదంలో ఉంది?",
        "నాకు ఎంత బదిలీ సమయం ఉంది?",
        "ప్రత్యామ్నాయ రైళ్లు ఉన్నాయా?",
    ],
}


def _detect_language(message: str, default_lang: str) -> str:
    low = message.lower()
    if "tamil" in low or "தமிழ்" in low:
        return "ta"
    if "hindi" in low or "हिन्दी" in low or "हिंदी" in low:
        return "hi"
    if "telugu" in low or "తెలుగు" in low:
        return "te"
    if "english" in low:
        return "en"
    # Detect Unicode script ranges
    for ch in message:
        cp = ord(ch)
        if 0x0B80 <= cp <= 0x0BFF:
            return "ta"
        if 0x0900 <= cp <= 0x097F:
            return "hi"
        if 0x0C00 <= cp <= 0x0C7F:
            return "te"
    return default_lang if default_lang in ("en", "ta", "hi", "te") else "en"


def answer_journey_question(
    message: str,
    journey_summary: Dict[str, Any],
    preferred_language: str = "en",
) -> Dict[str, Any]:
    """Generate a grounded, honest response using ONLY non-sensitive journey data."""
    lang = _detect_language(message, preferred_language)
    low = message.lower()

    data_source = journey_summary.get("data_source", "SIMULATED_DEMO")
    is_demo = bool(journey_summary.get("is_demo", True))
    legs = journey_summary.get("legs") or []
    conn = journey_summary.get("primary_connection")
    alts = journey_summary.get("alternatives") or []

    source_note_en = (
        "Note: This journey uses simulated demonstration data, not live railway tracking."
        if is_demo
        else "Note: Timings are based on your confirmed ticket details (no live railway API connected)."
    )
    source_note_map = {
        "en": source_note_en,
        "ta": "குறிப்பு: இது மாதிரி (DEMO) தரவு, நேரடி ரயில்வே API இணைக்கப்படவில்லை." if is_demo else "குறிப்பு: நீங்கள் உறுதிப்படுத்திய டிக்கெட் தகவல்களின் அடிப்படையில் இது காட்டப்படுகிறது.",
        "hi": "नोट: यह सिम्युलेटेड डेमो डेटा है, लाइव रेलवे डेटा नहीं है।" if is_demo else "नोट: यह आपके द्वारा पुष्टि की गई टिकट जानकारी पर आधारित है।",
        "te": "గమనిక: ఇది సిమ్యులేటెడ్ డెమో డేటా, లైవ్ రైల్వే డేటా కాదు." if is_demo else "గమనిక: ఇది మీరు నిర్ధారించిన టికెట్ వివరాల ఆధారంగా ఉంది.",
    }

    if not legs:
        reply_map = {
            "en": "No active journey is selected yet. Upload or add a ticket to start monitoring your connection.",
            "ta": "இன்னும் எந்தப் பயணமும் தேர்ந்தெடுக்கப்படவில்லை. தொடங்க டிக்கெட்டைப் பதிவேற்றுங்கள்.",
            "hi": "अभी कोई सक्रिय यात्रा चयनित नहीं है। निगरानी शुरू करने के लिए टिकट जोड़ें।",
            "te": "ఇంకా ఏ ప్రయాణం ఎంపిక చేయలేదు. ప్రారంభించడానికి టికెట్‌ను జోడించండి.",
        }
        return {"reply": reply_map[lang], "language": lang, "data_source": data_source, "suggestions": SUGGESTIONS[lang]}

    leg1 = legs[0]
    if conn is None:
        msg_map = {
            "en": f"Your single-leg journey {leg1['origin']} → {leg1['destination']} (Train {leg1['train_number']}) is active with +{leg1.get('delay_minutes', 0)} min delay. Add a connecting ticket to monitor transfers. {source_note_map['en']}",
            "ta": f"உங்கள் {leg1['origin']} → {leg1['destination']} (ரயில் {leg1['train_number']}) பயணம் செயலில் உள்ளது (+{leg1.get('delay_minutes', 0)} நிமிடம் தாமதம்). {source_note_map['ta']}",
            "hi": f"आपकी {leg1['origin']} → {leg1['destination']} (ट्रेन {leg1['train_number']}) यात्रा सक्रिय है (+{leg1.get('delay_minutes', 0)} मिनट देरी)। {source_note_map['hi']}",
            "te": f"మీ {leg1['origin']} → {leg1['destination']} (రైలు {leg1['train_number']}) ప్రయాణం సక్రియంగా ఉంది (+{leg1.get('delay_minutes', 0)} ని. ఆలస్యం). {source_note_map['te']}",
        }
        return {"reply": msg_map[lang], "language": lang, "data_source": data_source, "suggestions": SUGGESTIONS[lang]}

    station = conn["station"]
    buf = conn["remaining_buffer_minutes"]
    req = conn["estimated_required_transfer_minutes"]
    risk = conn["risk_level"]
    missed = conn["connection_missed"]
    score = conn["safety_score"]
    est_arr = conn["estimated_arrival"]
    conn_dep = conn["connecting_departure"]
    best_alt = next((a for a in alts if a.get("recommended")), alts[0] if alts else None)

    is_alt_q = any(k in low for k in ("alternative", "backup", "other train", "option", "மாற்று", "वैकल्पिक", "ప్రత్యామ్నాయ"))
    is_why_q = any(k in low for k in ("why", "reason", "risk", "ஏன்", "ஆபத்து", "क्यों", "जोखिम", "ఎందుకు", "ప్రమాదం"))
    is_time_q = any(k in low for k in ("how much", "buffer", "time", "transfer", "நேரம்", "இடைவெளி", "समय", "సమయం"))
    is_miss_q = any(k in low for k in ("miss", "what happens", "if my train", "delayed", "தவற", "தாமதம்", "छूट", "देरी", "మిస్", "ఆలస్యం"))
    is_catch_q = any(k in low for k in ("catch", "will i", "safe", "பிடிக்க", "पकड़", "అందుకో"))

    if is_alt_q:
        if best_alt:
            alt_text = {
                "en": f"For recovery from {station}, the best simulated option is {best_alt['train_name']} departing at {best_alt['departure']} and arriving at {best_alt['arrival']} ({best_alt['waiting_time_label']} wait, {best_alt['feasibility']}). Remember: this is a simulated suggestion — do not treat it as bookable live availability.",
                "ta": f"{station} நிலையத்திலிருந்து சிறந்த மாதிரி மாற்று ரயில்: {best_alt['train_name']}, புறப்பாடு {best_alt['departure']}, வருகை {best_alt['arrival']} (காத்திருப்பு: {best_alt['waiting_time_label']}). இது மாதிரி பரிந்துரை மட்டுமே; அதிகாரப்பூர்வ ரயில்வே தளத்தில் சரிபார்க்கவும்.",
                "hi": f"{station} से सबसे अच्छा सिम्युलेटेड विकल्प {best_alt['train_name']} है (प्रस्थान {best_alt['departure']}, आगमन {best_alt['arrival']}, प्रतीक्षा {best_alt['waiting_time_label']})। यह केवल सिम्युलेटेड सुझाव है; कृपया आधिकारिक स्रोत से पुष्टि करें।",
                "te": f"{station} నుండి ఉత్తమ సిమ్యులేటెడ్ ప్రత్యామ్నాయం {best_alt['train_name']} (బయలుదేరు {best_alt['departure']}, చేరు {best_alt['arrival']}, నిరీక్షణ {best_alt['waiting_time_label']}). ఇది డెమో సూచన మాత్రమే; అధికారిక వివరాలను తనిఖీ చేయండి.",
            }
            reply = alt_text[lang]
        else:
            reply = f"No alternative options are available in the current data. {source_note_map[lang]}"
    elif is_why_q:
        reasons = " ".join(conn.get("why_reasons", []))
        why_text = {
            "en": f"Your connection at {station} is currently {conn['status_label']} (Safety Score: {score}/100). {reasons}",
            "ta": f"{station} நிலையத்தில் உங்கள் இணைப்பு தற்போது {conn['status_label']} நிலையில் உள்ளது (மதிப்பெண்: {score}/100). வருகை: {est_arr}, இணைப்பு புறப்பாடு: {conn_dep}, மீதமுள்ள நேரம்: {buf} நிமிடம் (தேவையான மதிப்பீடு: {req} நிமிடம்).",
            "hi": f"{station} पर आपका कनेक्शन अभी {conn['status_label']} है (स्कोर: {score}/100)। आगमन: {est_arr}, अगला प्रस्थान: {conn_dep}, शेष समय: {buf} मिनट (अनुमानित आवश्यक: {req} मिनट)।",
            "te": f"{station} వద్ద మీ కనెక్షన్ ప్రస్తుతం {conn['status_label']} (స్కోర్: {score}/100). రాక: {est_arr}, తదుపరి రైలు: {conn_dep}, మిగిలిన సమయం: {buf} ని. (అవసరమైన అంచనా: {req} ని.).",
        }
        reply = why_text[lang]
    elif is_time_q:
        time_text = {
            "en": f"You currently have {buf} minutes between your estimated arrival ({est_arr}) and connecting departure ({conn_dep}) at {station}. The estimated minimum required transfer and boarding window is {req} minutes.",
            "ta": f"{station} நிலையத்தில் உங்கள் எதிர்பார்க்கப்படும் வருகை ({est_arr}) மற்றும் இணைப்பு ரயில் புறப்பாடு ({conn_dep}) இடையே {buf} நிமிடங்கள் உள்ளன. குறைந்தபட்ச தேவையான நேரம் சுமார் {req} நிமிடங்கள்.",
            "hi": f"{station} पर आपके अनुमानित आगमन ({est_arr}) और कनेक्टिंग प्रस्थान ({conn_dep}) के बीच {buf} मिनट हैं। न्यूनतम आवश्यक समय लगभग {req} मिनट अनुमानित है।",
            "te": f"{station} వద్ద మీ అంచనా రాక ({est_arr}) మరియు కనెక్టింగ్ రైలు ({conn_dep}) మధ్య {buf} నిమిషాలు ఉన్నాయి. కనీసం సుమారు {req} నిమిషాలు అవసరం.",
        }
        reply = time_text[lang]
    elif is_catch_q or is_miss_q:
        if missed:
            miss_text = {
                "en": f"With the current timings, your connection at {station} is likely missed ({buf} min remaining). Recommended next steps: (1) Open the Recovery Planner for backup options, (2) Verify live status on official railway channels, (3) Speak to station staff for onward assistance.",
                "ta": f"தற்போதைய நேரத்தின்படி {station} இணைப்பு தவறும் வாய்ப்பு அதிகம் ({buf} நிமிடம்). அடுத்த நடவடிக்கைகள்: (1) மாற்று பயணத் திட்டத்தைப் பார்க்கவும், (2) அதிகாரப்பூர்வ ரயில்வே தகவலைச் சரிபார்க்கவும், (3) நிலைய அதிகாரிகளைத் தொடர்பு கொள்ளவும்.",
                "hi": f"वर्तमान समय के अनुसार {station} का कनेक्शन छूटने की संभावना है ({buf} मिनट)। अगले कदम: (1) रिकवरी प्लानर में वैकल्पिक ट्रेन देखें, (2) आधिकारिक रेलवे स्थिति जांचें, (3) स्टेशन कर्मचारियों से सहायता लें।",
                "te": f"ప్రస్తుత సమయం ప్రకారం {station} కనెక్షన్ మిస్ అయ్యే అవకాశం ఉంది ({buf} ని.). తదుపరి చర్యలు: (1) రికవరీ ప్లానర్‌లో ప్రత్యామ్నాయాలను చూడండి, (2) అధికారిక రైల్వే సమాచారాన్ని తనిఖీ చేయండి, (3) స్టేషన్ సిబ్బందిని సంప్రదించండి.",
            }
            reply = miss_text[lang]
        else:
            catch_text = {
                "en": f"Right now your connection at {station} is {conn['status_label']} with {buf} min left (est. {req} min needed, Safety Score {score}/100). {'Stay prepared and move promptly upon arrival.' if risk != 'LOW' else 'You have a comfortable buffer.'} {conn['recommendation']}",
                "ta": f"தற்போது {station} இணைப்பு {conn['status_label']} நிலையில் உள்ளது. {buf} நிமிடம் மீதம் உள்ளது (தேவையானது ~{req} நிமிடம், பாதுகாப்பு மதிப்பெண் {score}/100). {conn['recommendation']}",
                "hi": f"अभी {station} कनेक्शन {conn['status_label']} है। {buf} मिनट शेष हैं (आवश्यक ~{req} मिनट, स्कोर {score}/100)।",
                "te": f"ప్రస్తుతం {station} కనెక్షన్ {conn['status_label']} స్థితిలో ఉంది. {buf} ని. మిగిలి ఉంది (అవసరం ~{req} ని., స్కోర్ {score}/100).",
            }
            reply = catch_text[lang]
    else:
        overview_text = {
            "en": (
                f"Journey summary ({journey_summary['title']}): Leg 1 arrives at {station} around {est_arr} "
                f"(+{leg1.get('delay_minutes', 0)} min delay). Connecting departure is {conn_dep}. "
                f"Buffer: {buf} min · Risk: {conn['status_label']} · Safety Score: {score}/100. "
                f"{conn['recommendation']}"
            ),
            "ta": (
                f"பயணச் சுருக்கம் ({journey_summary['title']}): முதல் ரயில் {station} நிலையத்தை சுமார் {est_arr} மணிக்கு அடையும் "
                f"(+{leg1.get('delay_minutes', 0)} நிமிடம் தாமதம்). இணைப்பு ரயில் {conn_dep} மணிக்கு புறப்படும். "
                f"மீதமுள்ள இடைவெளி: {buf} நிமிடம் · நிலை: {conn['status_label']} · மதிப்பெண்: {score}/100."
            ),
            "hi": (
                f"यात्रा सारांश ({journey_summary['title']}): पहली ट्रेन {station} लगभग {est_arr} बजे पहुंचेगी "
                f"(+{leg1.get('delay_minutes', 0)} मिनट देरी)। कनेक्टिंग ट्रेन {conn_dep} बजे जाएगी। "
                f"शेष समय: {buf} मिनट · जोखिम: {conn['status_label']} · स्कोर: {score}/100।"
            ),
            "te": (
                f"ప్రయాణ సారాంశం ({journey_summary['title']}): మొదటి రైలు {station}కు సుమారు {est_arr}కి చేరుకుంటుంది "
                f"(+{leg1.get('delay_minutes', 0)} ని. ఆలస్యం). కనెక్టింగ్ రైలు {conn_dep}కి బయలుదేరుతుంది. "
                f"మిగిలిన సమయం: {buf} ని. · స్థితి: {conn['status_label']} · స్కోర్: {score}/100."
            ),
        }
        reply = overview_text[lang]

    return {
        "reply": f"{reply}\n\n{source_note_map[lang]}",
        "language": lang,
        "data_source": data_source,
        "suggestions": SUGGESTIONS[lang],
        "pii_exposed": False,
    }
