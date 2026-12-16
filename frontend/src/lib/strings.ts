// UI strings in English and Hindi. Result text (flags, actions, explanations) comes from the API.
// Hindi: plain everyday words. Strings marked "HI-CHECK" need a native speaker's review.

export const STRINGS = {
  // nav / chrome
  nav_check: { en: "Check", hi: "जाँचें" },
  nav_live: { en: "Live reports", hi: "लाइव रिपोर्ट" },
  nav_privacy: { en: "Privacy", hi: "प्राइवेसी" },
  theme_dark: { en: "Dark mode", hi: "डार्क मोड" },
  theme_light: { en: "Light mode", hi: "लाइट मोड" },
  lang_switch: { en: "हिंदी में देखें", hi: "View in English" },

  // hero
  hero_title: { en: "Something feels off? Check it first.", hi: "कुछ गड़बड़ लग रहा है? पहले जाँच लें।" },
  hero_sub: {
    en: "Messages, QR codes, screenshots, UPI IDs and payment requests. Know the risk in seconds, before you pay, scan or share a PIN.",
    hi: "मैसेज, QR कोड, स्क्रीनशॉट, UPI ID और पेमेंट रिक्वेस्ट। पैसे देने, स्कैन करने या PIN डालने से पहले, सेकंडों में खतरा जानें।",
  },
  input_placeholder: {
    en: "Paste the message, a UPI ID (like name@okaxis) or a upi:// payment link",
    hi: "मैसेज, UPI ID (जैसे name@okaxis) या upi:// पेमेंट लिंक यहाँ डालें",
  },
  add_photo: { en: "Add a photo", hi: "फ़ोटो जोड़ें" },
  take_photo: { en: "Take a photo", hi: "फ़ोटो खींचें" },
  who_sent: { en: "Who sent it?", hi: "किसने भेजा?" },
  who_sent_hint: { en: "e.g. VM-SBIINB or +91 98765 43210", hi: "जैसे VM-SBIINB या +91 98765 43210" },
  channel: { en: "Where did it come from?", hi: "कहाँ आया?" },
  ch_sms: { en: "SMS", hi: "SMS" },
  ch_whatsapp: { en: "WhatsApp", hi: "WhatsApp" },
  ch_call: { en: "Phone call", hi: "फ़ोन कॉल" },
  ch_other: { en: "Other", hi: "अन्य" },
  more_details: { en: "Add details (optional)", hi: "और जानकारी (ज़रूरी नहीं)" },
  check_btn: { en: "Check", hi: "जाँचें" },
  checking: { en: "Checking…", hi: "जाँच हो रही है…" },
  reading_image: {
    en: "Reading the picture… this can take a few seconds",
    hi: "फ़ोटो पढ़ रहे हैं… कुछ सेकंड लग सकते हैं",
  },
  detected_text: { en: "We'll check this as a message", hi: "इसे मैसेज की तरह जाँचेंगे" },
  detected_upi: { en: "We'll check this UPI ID", hi: "इस UPI ID की जाँच करेंगे" },
  detected_qr: { en: "We'll check this payment link", hi: "इस पेमेंट लिंक की जाँच करेंगे" },
  upi_amount: { en: "Amount (₹)", hi: "रकम (₹)" },
  upi_note: { en: "Note shown with the request", hi: "रिक्वेस्ट के साथ लिखा नोट" },
  upi_collect: {
    en: "They are asking me to pay (collect request)",
    hi: "वे मुझसे पैसे माँग रहे हैं (कलेक्ट रिक्वेस्ट)",
  },
  photo_what: { en: "What is in this photo?", hi: "इस फ़ोटो में क्या है?" },
  photo_qr: { en: "A QR code", hi: "QR कोड" },
  photo_screenshot: { en: "A screenshot of a message", hi: "मैसेज का स्क्रीनशॉट" },
  photo_remove: { en: "Remove photo", hi: "फ़ोटो हटाएँ" },
  photos_n: { en: "{n} photos — each is checked separately", hi: "{n} फ़ोटो — हर एक की अलग जाँच होगी" },
  photo_n_of: { en: "Photo {i}", hi: "फ़ोटो {i}" },
  add_more_photos: { en: "Add more photos", hi: "और फ़ोटो जोड़ें" },
  text_item: { en: "Message", hi: "मैसेज" },
  batch_title: { en: "You checked {n} things. Showing the riskiest first.", hi: "आपने {n} चीज़ें जाँचीं। सबसे खतरनाक पहले दिखा रहे हैं।" },
  batch_failed: { en: "Couldn't check {n} of them: {d}", hi: "{n} की जाँच नहीं हो पाई: {d}" },
  too_many_photos: { en: "Up to {n} photos at a time.", hi: "एक बार में ज़्यादा से ज़्यादा {n} फ़ोटो।" },
  photo_context: {
    en: "What did the message with this QR say? (optional)",
    hi: "इस QR के साथ मैसेज में क्या लिखा था? (ज़रूरी नहीं)",
  },
  try_example: { en: "Try an example:", hi: "उदाहरण आज़माएँ:" },
  empty_input: { en: "Paste a message or add a photo first.", hi: "पहले मैसेज डालें या फ़ोटो जोड़ें।" },
  privacy_line: {
    en: "We don't save your message or photo. Screenshots are read by Google Gemini.",
    hi: "हम आपका मैसेज या फ़ोटो सेव नहीं करते। स्क्रीनशॉट Google Gemini पढ़ता है।",
  },

  // wake-up
  waking: {
    en: "Waking up the checker… the first check can take up to a minute.",
    hi: "चेकर चालू हो रहा है… पहली जाँच में एक मिनट तक लग सकता है।",
  },
  server_down: {
    en: "Can't reach the checker right now. Don't pay anyone until you can check.",
    hi: "अभी चेकर से जुड़ नहीं पा रहे। जाँच होने तक किसी को पैसे न दें।",
  },
  prescore_label: { en: "Preliminary", hi: "शुरुआती" },

  // result
  verdict_scam: { en: "Scam", hi: "धोखा" },
  verdict_suspicious: { en: "Suspicious", hi: "शक वाला" }, // HI-CHECK
  verdict_low_risk: { en: "Low risk", hi: "कम खतरा" },
  verdict_not_sure: { en: "Not sure", hi: "पक्का नहीं" },
  risk_score: { en: "Risk score", hi: "खतरे का स्कोर" },
  confidence: { en: "Confidence", hi: "भरोसा" },
  conf_high: { en: "high", hi: "ज़्यादा" },
  conf_medium: { en: "medium", hi: "मध्यम" },
  conf_low: { en: "low", hi: "कम" },
  red_flags: { en: "Red flags we found", hi: "हमें ये खतरे दिखे" },
  no_flags: { en: "No warning signs found.", hi: "कोई खतरे का संकेत नहीं मिला।" },
  you_checked: { en: "You checked", hi: "आपने जाँचा" },
  why_score: { en: "Why this score?", hi: "यह स्कोर क्यों?" },
  why_intro: {
    en: "Each red flag adds risk. Score = 100 × (1 − (1−w₁)(1−w₂)…). Rules decide the score, not AI.",
    hi: "हर खतरा स्कोर बढ़ाता है। स्कोर = 100 × (1 − (1−w₁)(1−w₂)…)। स्कोर नियम तय करते हैं, AI नहीं।",
  },
  weight: { en: "Weight", hi: "वज़न" },
  running: { en: "Score so far", hi: "अब तक स्कोर" },
  capped: {
    en: "Capped at {n} because the payee is on our official list.",
    hi: "{n} पर रोका गया, क्योंकि यह ID हमारी आधिकारिक सूची में है।",
  },
  timing: { en: "Rules took {e} ms · total {t} ms", hi: "नियमों में {e} ms · कुल {t} ms" },
  timing_ocr: { en: "Reading the picture took {o} ms", hi: "फ़ोटो पढ़ने में {o} ms लगे" },
  payment_details: { en: "Payment details", hi: "पेमेंट की जानकारी" },
  pays_to: { en: "Money goes to", hi: "पैसे जाएँगे" },
  name_shown: { en: "Name shown", hi: "दिखाया गया नाम" },
  name_unverified: { en: "not verified — anyone can type this", hi: "जाँचा नहीं गया — कोई भी लिख सकता है" },
  app_behind: { en: "UPI app", hi: "UPI ऐप" },
  unknown_app: { en: "Unknown app", hi: "अनजान ऐप" },
  amount: { en: "Amount", hi: "रकम" },
  note: { en: "Note", hi: "नोट" },
  account_type: { en: "Account", hi: "खाता" },
  merchant: { en: "Registered shop/business", hi: "रजिस्टर्ड दुकान/कारोबार" },
  personal: { en: "Personal account", hi: "निजी खाता" },
  qr_takes_money: {
    en: "Scanning, paying or approving this sends money FROM your account. It never brings money in.",
    hi: "इसे स्कैन, पे या अप्रूव करने पर पैसे आपके खाते से जाते हैं। इससे पैसे कभी आते नहीं।",
  },
  community: { en: "Reports from other people", hi: "दूसरे लोगों की रिपोर्ट" },
  status_none: { en: "not reported yet", hi: "अभी तक रिपोर्ट नहीं" },
  status_seen: { en: "reported {n}×, not confirmed yet", hi: "{n} बार रिपोर्ट, अभी पक्का नहीं" },
  status_community: { en: "reported by {n} people", hi: "{n} लोगों ने रिपोर्ट किया" },
  status_confirmed: { en: "confirmed scam", hi: "पक्का धोखा" },
  extracted_text: { en: "Text we read from the picture", hi: "फ़ोटो से पढ़ा गया टेक्स्ट" },
  pin_rule: {
    en: "Never share your UPI PIN or OTP. You never need a PIN to receive money.",
    hi: "अपना UPI PIN या OTP कभी न बताएँ। पैसे लेने के लिए PIN की ज़रूरत कभी नहीं होती।",
  },
  not_sure_body: {
    en: "We couldn't read this properly. Don't pay until you're sure.",
    hi: "हम इसे ठीक से पढ़ नहीं पाए। पक्का होने तक पैसे न दें।",
  },
  retake: { en: "Try another photo", hi: "दूसरी फ़ोटो आज़माएँ" },
  paste_instead: { en: "Type or paste the text instead", hi: "टेक्स्ट टाइप या पेस्ट करें" },
  report_btn: { en: "Report this", hi: "रिपोर्ट करें" },
  check_another: { en: "Check something else", hi: "कुछ और जाँचें" },
  earlier_checks: { en: "Earlier checks", hi: "पिछली जाँचें" },
  back_to_result: { en: "Back to the last result", hi: "पिछला नतीजा देखें" },

  // report
  report_title: { en: "Report to warn others", hi: "दूसरों को सावधान करने के लिए रिपोर्ट करें" },
  report_what: { en: "What are you reporting?", hi: "आप क्या रिपोर्ट कर रहे हैं?" },
  report_type: { en: "Type of scam", hi: "धोखे का प्रकार" },
  report_value: { en: "UPI ID, phone number, sender or link", hi: "UPI ID, फ़ोन नंबर, भेजने वाला या लिंक" },
  report_consent: {
    en: "I agree to the privacy notice. We store a random device ID, what I report and the time — never my name, number or message.",
    hi: "मैं प्राइवेसी नोटिस से सहमत हूँ। आपका रैंडम डिवाइस ID, रिपोर्ट की गई चीज़ और समय सेव होगा — आपका नाम, नंबर या मैसेज कभी नहीं।",
  },
  report_send: { en: "Send report", hi: "रिपोर्ट भेजें" },
  report_sending: { en: "Sending…", hi: "भेज रहे हैं…" },
  report_thanks: { en: "Thank you. Your report was counted.", hi: "धन्यवाद। आपकी रिपोर्ट गिनी गई।" },
  report_not_counted: { en: "Saved, but not counted:", hi: "सेव हुई, पर गिनी नहीं गई:" },
  reason_already_reported_from_this_device: {
    en: "you already reported this from this device.",
    hi: "आप इस डिवाइस से पहले ही रिपोर्ट कर चुके हैं।",
  },
  reason_same_network_today: {
    en: "someone on your network already reported it today.",
    hi: "आपके नेटवर्क से आज पहले ही रिपोर्ट हो चुकी है।",
  },
  reason_allowlisted_official_id: {
    en: "this is a known official ID.",
    hi: "यह एक जानी-मानी आधिकारिक ID है।",
  },
  report_status_now: { en: "Status now: {s} · {n} reports", hi: "अभी की स्थिति: {s} · {n} रिपोर्ट" },
  report_masked_note: {
    en: "It stays hidden on the live board until 3 different people on 2 networks report it.",
    hi: "जब तक 2 नेटवर्क के 3 अलग लोग रिपोर्ट न करें, लाइव बोर्ड पर यह छिपा रहेगा।",
  },
  report_call_1930: {
    en: "Lost money? Call 1930 (National Cyber Crime Helpline) or visit cybercrime.gov.in.",
    hi: "पैसे गए? 1930 (राष्ट्रीय साइबर क्राइम हेल्पलाइन) पर कॉल करें या cybercrime.gov.in पर जाएँ।",
  },
  close: { en: "Close", hi: "बंद करें" },
  tt_upi_id: { en: "UPI ID", hi: "UPI ID" },
  tt_phone: { en: "Phone number", hi: "फ़ोन नंबर" },
  tt_sender_header: { en: "SMS sender", hi: "SMS भेजने वाला" },
  tt_url: { en: "Link", hi: "लिंक" },

  // live
  live_title: { en: "Live scam reports", hi: "लाइव धोखा रिपोर्ट" },
  live_sub: {
    en: "What people are reporting right now. Updates every 5 seconds.",
    hi: "लोग अभी क्या रिपोर्ट कर रहे हैं। हर 5 सेकंड में अपडेट।",
  },
  updated_ago: { en: "Updated {s}s ago", hi: "{s} सेकंड पहले अपडेट" },
  sample_data: { en: "Includes sample data", hi: "इसमें सैंपल डेटा शामिल है" },
  reports_today: { en: "Reports today", hi: "आज की रिपोर्ट" },
  checks_today: { en: "Checks today", hi: "आज की जाँच" },
  p95: { en: "Check speed (95% under)", hi: "जाँच की रफ़्तार (95% इससे कम)" },
  top_types: { en: "Top scam types · last 7 days", hi: "सबसे ज़्यादा धोखे · पिछले 7 दिन" },
  new_today: { en: "New UPI IDs & numbers today", hi: "आज के नए UPI ID और नंबर" },
  recent: { en: "Latest reports", hi: "ताज़ा रिपोर्ट" },
  masked_tip: {
    en: "Hidden until 3 people on 2 networks report it, to protect against false reports.",
    hi: "झूठी रिपोर्ट से बचाने के लिए, 2 नेटवर्क के 3 लोगों की रिपोर्ट तक छिपा है।",
  },
  nothing_yet: { en: "Nothing yet today.", hi: "आज अभी कुछ नहीं।" },
  reports_n: { en: "{n} reports", hi: "{n} रिपोर्ट" },

  // privacy
  privacy_title: { en: "Your privacy", hi: "आपकी प्राइवेसी" },
  privacy_sub: {
    en: "No login, no tracking. Here is exactly what we keep (DPDP Act 2023).",
    hi: "कोई लॉगिन नहीं, कोई ट्रैकिंग नहीं। हम क्या रखते हैं, यहाँ साफ़ लिखा है (DPDP कानून 2023)।",
  },
  pv_when: { en: "When", hi: "कब" },
  pv_store: { en: "We store", hi: "हम क्या रखते हैं" },
  pv_why: { en: "Why", hi: "क्यों" },
  pv_how_long: { en: "How long", hi: "कब तक" },
  pv_check: { en: "You check something", hi: "आप कुछ जाँचते हैं" },
  pv_check_store: {
    en: "Only an anonymous count: input type, score, verdict, scam type, time taken",
    hi: "सिर्फ़ एक गिनती: किस तरह की जाँच, स्कोर, नतीजा, धोखे का प्रकार, लगा समय",
  },
  pv_check_why: { en: "Live totals and speed", hi: "लाइव गिनती और रफ़्तार" },
  pv_check_long: { en: "Until the demo is reset", hi: "डेमो रीसेट होने तक" },
  pv_report: { en: "You send a report", hi: "आप रिपोर्ट भेजते हैं" },
  pv_report_store: {
    en: "A random device ID, what you reported, scam type, red flag names, time",
    hi: "रैंडम डिवाइस ID, आपने क्या रिपोर्ट किया, धोखे का प्रकार, खतरों के नाम, समय",
  },
  pv_report_why: { en: "Fair counting, live board", hi: "सही गिनती, लाइव बोर्ड" },
  pv_report_long: { en: "Until you delete it", hi: "जब तक आप न हटाएँ" },
  pv_net: { en: "You send a report", hi: "आप रिपोर्ट भेजते हैं" },
  pv_net_store: {
    en: "A network code that changes daily and can't be turned back into your IP address",
    hi: "एक नेटवर्क कोड जो रोज़ बदलता है और जिससे आपका IP पता वापस नहीं निकाला जा सकता",
  },
  pv_net_why: { en: "Stops one network from spamming reports", hi: "एक नेटवर्क से ढेर सारी झूठी रिपोर्ट रोकने के लिए" },
  pv_net_long: { en: "7 days", hi: "7 दिन" },
  pv_never: { en: "Never stored", hi: "कभी सेव नहीं होता" },
  pv_never_list: {
    en: "Your name, phone number, IP address, location, message text, screenshots, QR images, contacts or SMS inbox.",
    hi: "आपका नाम, फ़ोन नंबर, IP पता, लोकेशन, मैसेज, स्क्रीनशॉट, QR फ़ोटो, कॉन्टैक्ट या SMS इनबॉक्स।",
  },
  pv_others: { en: "Who else sees data", hi: "डेटा और कौन देखता है" },
  pv_gemini: {
    en: "Screenshots are sent to Google Gemini only to read the text. On the free tier Google may use inputs to improve its products. QR photos are read on our server and sent nowhere.",
    hi: "स्क्रीनशॉट सिर्फ़ टेक्स्ट पढ़ने के लिए Google Gemini को भेजे जाते हैं। फ़्री प्लान में Google इन्हें अपने प्रोडक्ट सुधारने में इस्तेमाल कर सकता है। QR फ़ोटो हमारे सर्वर पर पढ़ी जाती है और कहीं नहीं भेजी जाती।",
  },
  pv_permissions: {
    en: "We ask for no permissions. The camera is used only if you tap “Take a photo”, the microphone only while you use “Speak”.",
    hi: "हम कोई परमिशन नहीं माँगते। कैमरा सिर्फ़ तब, जब आप “फ़ोटो खींचें” दबाएँ, और माइक सिर्फ़ “बोलें” इस्तेमाल करते समय।", // HI-CHECK
  },
  pv_voice: {
    en: "Voice: when you tap “Speak”, your browser turns your voice into text (Chrome sends the audio to Google for this). We only get the text, and we don't save it. Reading aloud uses your device's voices; if it has none for your language, the browser may use an online voice, which sends the answer text to Google or Microsoft.",
    hi: "आवाज़: “बोलें” दबाने पर आपका ब्राउज़र आवाज़ को टेक्स्ट में बदलता है (Chrome इसके लिए आवाज़ Google को भेजता है)। हमें सिर्फ़ टेक्स्ट मिलता है, और हम उसे सेव नहीं करते। बोलकर सुनाने के लिए आपके फ़ोन की आवाज़ इस्तेमाल होती है; अगर आपकी भाषा की आवाज़ न हो, तो ब्राउज़र ऑनलाइन आवाज़ इस्तेमाल कर सकता है, जो जवाब का टेक्स्ट Google या Microsoft को भेजती है।", // HI-CHECK
  },
  pv_ai: {
    en: "AI double-check: only if you tap it, the message text (never photos) is sent to Google Gemini for a second opinion.",
    hi: "AI से दोबारा जाँच: सिर्फ़ आपके दबाने पर, मैसेज का टेक्स्ट (फ़ोटो कभी नहीं) दूसरी राय के लिए Google Gemini को भेजा जाता है।", // HI-CHECK
  },
  pv_feedback: { en: "You say a result is wrong", hi: "आप बताते हैं कि नतीजा गलत है" },
  pv_feedback_store: {
    en: "A random device ID, the result's score, verdict and red flag names, your reason. The UPI ID or SMS sender only if you tick the box. Never the message.",
    hi: "रैंडम डिवाइस ID, नतीजे का स्कोर, फ़ैसला और खतरों के नाम, आपकी वजह। UPI ID या SMS भेजने वाला सिर्फ़ तब, जब आप बॉक्स पर टिक करें। मैसेज कभी नहीं।", // HI-CHECK
  },
  pv_feedback_why: { en: "So a person can fix rules that are wrong", hi: "ताकि कोई व्यक्ति गलत नियम ठीक कर सके" }, // HI-CHECK
  delete_title: { en: "Delete my data", hi: "मेरा डेटा हटाएँ" },
  delete_body: {
    en: "Deletes every report and every “result is wrong” message sent from this browser. This can't be undone.",
    hi: "इस ब्राउज़र से भेजी गई सारी रिपोर्ट और “नतीजा गलत है” वाली राय हटा देगा। यह वापस नहीं होगा।", // HI-CHECK
  },
  delete_btn: { en: "Delete my reports", hi: "मेरी रिपोर्ट हटाएँ" },
  delete_confirm: { en: "Yes, delete them", hi: "हाँ, हटा दें" },
  delete_done: { en: "Deleted {n} reports and {f} feedback.", hi: "{n} रिपोर्ट और {f} राय हटा दी गईं।" }, // HI-CHECK
  error_generic: { en: "Something went wrong.", hi: "कुछ गड़बड़ हो गई।" },

  // ---- voice (all new Hindi below: HI-CHECK) ----
  mic_btn: { en: "Speak", hi: "बोलें" },
  mic_stop: { en: "Stop", hi: "रोकें" },
  mic_listening: {
    en: "Listening… say or read out the message, then tap Stop.",
    hi: "सुन रहे हैं… मैसेज बोलें या पढ़कर सुनाएँ, फिर “रोकें” दबाएँ।",
  },
  mic_denied: {
    en: "The microphone is blocked. Allow it in your browser settings, or type instead.",
    hi: "माइक बंद है। ब्राउज़र की सेटिंग में माइक चालू करें, या टाइप करें।",
  },
  mic_no_speech: { en: "We didn't hear anything. Try again closer to the phone.", hi: "कुछ सुनाई नहीं दिया। फ़ोन के पास बोलकर फिर कोशिश करें।" },
  mic_network: { en: "Speaking needs the internet. Type the message instead.", hi: "बोलकर लिखने के लिए इंटरनेट चाहिए। मैसेज टाइप करें।" },
  mic_error: { en: "Speaking didn't work this time. Type the message instead.", hi: "इस बार बोलकर लिखना नहीं चला। मैसेज टाइप करें।" },
  listen_btn: { en: "Listen", hi: "सुनें" },
  listen_stop: { en: "Stop", hi: "रोकें" },
  read_aloud_toggle: { en: "Read the answer aloud", hi: "जवाब बोलकर सुनाएँ" },
  no_hindi_voice: {
    en: "This device has no Hindi voice, so it reads in English.",
    hi: "इस डिवाइस में हिंदी आवाज़ नहीं है, इसलिए अंग्रेज़ी में सुनाएगा।",
  },
  spoken_score: { en: "Risk score {n} out of 100.", hi: "खतरे का स्कोर 100 में से {n}।" },
  spoken_flags: { en: "Red flags:", hi: "खतरे के संकेत:" },

  // ---- explainable scoring ----
  rules_part: { en: "1 · Rules", hi: "1 · नियम" },
  ai_part: { en: "2 · AI second opinion (optional)", hi: "2 · AI की दूसरी राय (ज़रूरी नहीं)" },
  flag_col: { en: "Red flag", hi: "खतरे का संकेत" },
  thresholds: {
    en: "70 or more = scam · 40 to 69 = suspicious · under 40 = low risk.",
    hi: "70 या ज़्यादा = धोखा · 40 से 69 = शक वाला · 40 से कम = कम खतरा।",
  },
  source_rule: { en: "Rule", hi: "नियम" },
  source_ai: { en: "AI", hi: "AI" },
  ai_intro: {
    en: "AI reads the message again. It can only add risk, never lower it, and only for words it can quote from your message. It never decides alone.",
    hi: "AI मैसेज दोबारा पढ़ता है। वह सिर्फ़ खतरा बढ़ा सकता है, घटा नहीं सकता, और सिर्फ़ उन शब्दों पर जो आपके मैसेज में हैं। वह अकेले फ़ैसला कभी नहीं करता।",
  },
  ai_btn: { en: "Ask AI to double-check", hi: "AI से दोबारा जँचवाएँ" },
  ai_busy: { en: "AI is reading…", hi: "AI पढ़ रहा है…" },
  ai_sends: { en: "Sends the message text (never photos) to Google Gemini.", hi: "मैसेज का टेक्स्ट (फ़ोटो कभी नहीं) Google Gemini को भेजा जाएगा।" },
  ai_none: { en: "AI found nothing the rules missed.", hi: "AI को ऐसा कुछ नहीं मिला जो नियमों से छूटा हो।" },
  ai_unavailable: {
    en: "AI isn't available right now. The rules' answer above still stands.",
    hi: "AI अभी उपलब्ध नहीं है। ऊपर नियमों का जवाब ही मान्य है।",
  },
  ai_mock: { en: "Demo mode: this is a sample AI answer.", hi: "डेमो मोड: यह AI का सैंपल जवाब है।" },
  ai_score_change: { en: "With AI's extra signs: {a} → {b}", hi: "AI के अतिरिक्त संकेतों के साथ: {a} → {b}" },
  ai_same: { en: "Score stays {n}.", hi: "स्कोर {n} ही रहा।" },
  ai_model: { en: "Model {m} · {ms} ms", hi: "मॉडल {m} · {ms} ms" },
  ai_not_text: {
    en: "AI double-check needs text, and this photo had none we could read.",
    hi: "AI जाँच के लिए टेक्स्ट चाहिए, और इस फ़ोटो में पढ़ने लायक टेक्स्ट नहीं था।",
  },

  // ---- "this result is wrong" ----
  wrong_btn: { en: "Is this result wrong?", hi: "क्या यह नतीजा गलत है?" },
  fb_title: { en: "Tell us this result is wrong", hi: "बताएँ कि यह नतीजा गलत है" },
  fb_sub: {
    en: "A person on our team reviews it. Your feedback never changes a score by itself.",
    hi: "हमारी टीम का एक व्यक्ति इसे देखेगा। आपकी राय से स्कोर अपने-आप नहीं बदलता।",
  },
  fb_kind: { en: "What's wrong?", hi: "क्या गलत है?" },
  fb_false_positive: { en: "It's safe, but you warned me", hi: "यह सुरक्षित है, फिर भी चेतावनी दी" },
  fb_missed_scam: { en: "It's a scam, but you missed it", hi: "यह धोखा है, पर पकड़ा नहीं गया" },
  fb_reason: { en: "Why do you think so?", hi: "आपको ऐसा क्यों लगता है?" },
  fbr_known_sender: { en: "It's really from my bank or a company I use", hi: "यह सच में मेरे बैंक या कंपनी से है" },
  fbr_known_person: { en: "It's from someone I know", hi: "यह मेरे किसी जानने वाले से है" },
  fbr_real_shop: { en: "It's a real shop or business", hi: "यह असली दुकान या कारोबार है" },
  fbr_expected: { en: "I was expecting this message or payment", hi: "मुझे इसी मैसेज या पेमेंट का इंतज़ार था" },
  fbr_other: { en: "Something else", hi: "कुछ और" },
  fbr_lost_money: { en: "I or someone I know lost money to it", hi: "मेरे या किसी जानने वाले के पैसे गए" },
  fbr_asked_pin_otp: { en: "It asked for a PIN, OTP or password", hi: "इसने PIN, OTP या पासवर्ड माँगा" },
  fbr_fake_org: { en: "It pretends to be a bank, company or office", hi: "यह बैंक, कंपनी या दफ़्तर होने का नाटक करता है" },
  fb_share_target: {
    en: "Also share {v} so a reviewer can check it. Only tick this for a bank or business ID, not a person's.",
    hi: "{v} भी भेजें ताकि जाँचने वाला इसे देख सके। सिर्फ़ बैंक या कारोबार की ID हो तो टिक करें, किसी व्यक्ति की नहीं।",
  },
  fb_consent: {
    en: "I agree to the privacy notice. We store a random device ID, the result (score and red flag names) and my reason — never my message.",
    hi: "मैं प्राइवेसी नोटिस से सहमत हूँ। रैंडम डिवाइस ID, नतीजा (स्कोर और खतरों के नाम) और मेरी वजह सेव होगी — मेरा मैसेज कभी नहीं।",
  },
  fb_send: { en: "Send to a reviewer", hi: "जाँचने वाले को भेजें" },
  fb_thanks: { en: "Thank you. A reviewer will look at it.", hi: "धन्यवाद। जाँचने वाला इसे देखेगा।" },
  fb_dup: { en: "You already sent feedback for this result.", hi: "आप इस नतीजे पर पहले ही राय भेज चुके हैं।" },
  fb_careful: {
    en: "Until then, if you're unsure, don't pay. Call the person or company on a number you already know.",
    hi: "तब तक, अगर शक हो तो पैसे न दें। पहले से पता नंबर पर उस व्यक्ति या कंपनी को कॉल करें।",
  },

  // ---- reviewer screen ----
  rv_title: { en: "Review: results people say are wrong", hi: "समीक्षा: जिन नतीजों को लोग गलत बताते हैं" },
  rv_sub: {
    en: "Feedback never changes scores. Accept a case to fix it in the data files and add it to the test set. Reject it if the result was right.",
    hi: "राय से स्कोर नहीं बदलते। मामला मानें, तो उसे डेटा फ़ाइलों में ठीक करें और टेस्ट सेट में जोड़ें। नतीजा सही था, तो नकारें।",
  },
  rv_token: { en: "Reviewer token", hi: "समीक्षक टोकन" },
  rv_open_btn: { en: "Open the queue", hi: "सूची खोलें" },
  rv_forget: { en: "Forget token", hi: "टोकन हटाएँ" },
  rv_open: { en: "Open", hi: "खुले" },
  rv_accepted: { en: "Accepted", hi: "माने गए" },
  rv_rejected: { en: "Rejected", hi: "नकारे गए" },
  rv_all: { en: "All", hi: "सभी" },
  rv_said_safe: { en: "Said safe, we warned", hi: "सुरक्षित बताया, हमने चेताया" },
  rv_said_scam: { en: "Said scam, we missed", hi: "धोखा बताया, हम चूके" },
  rv_flags_title: { en: "Red flags in disputed results", hi: "विवादित नतीजों में खतरे के संकेत" },
  rv_flags_help: {
    en: "How often each rule fired in results people disputed. Rejected cases are left out.",
    hi: "विवादित नतीजों में हर नियम कितनी बार लगा। नकारे गए मामले शामिल नहीं।",
  },
  rv_col_weight: { en: "Weight now", hi: "अभी का वज़न" },
  rv_items: { en: "Cases", hi: "मामले" },
  rv_empty: { en: "Nothing here.", hi: "यहाँ कुछ नहीं।" },
  rv_ai: { en: "AI score {n}", hi: "AI स्कोर {n}" },
  rv_old_pack: { en: "Scored with older rules ({v})", hi: "पुराने नियमों से स्कोर ({v})" },
  rv_shared: { en: "Shared ID", hi: "भेजी गई ID" },
  rv_note: { en: "Reviewer note (optional)", hi: "समीक्षक नोट (ज़रूरी नहीं)" },
  rv_accept: { en: "Accept: the rules were wrong", hi: "मानें: नियम गलत थे" },
  rv_reject: { en: "Reject: the result was right", hi: "नकारें: नतीजा सही था" },
  rv_reopen: { en: "Reopen", hi: "फिर खोलें" },
  rv_reviewed: { en: "Reviewed {t}", hi: "समीक्षा {t}" },
  rv_link: { en: "Reviewer screen", hi: "समीक्षक स्क्रीन" },
  ik_text: { en: "Message", hi: "मैसेज" },
  ik_upi: { en: "UPI ID", hi: "UPI ID" },
  ik_qr_text: { en: "Payment link", hi: "पेमेंट लिंक" },
  ik_qr_image: { en: "QR photo", hi: "QR फ़ोटो" },
  ik_screenshot: { en: "Screenshot", hi: "स्क्रीनशॉट" },

  // ---- share target / install ----
  share_loading: { en: "Opening what you shared…", hi: "आपने जो शेयर किया, उसे खोल रहे हैं…" },
  share_files_dropped: {
    en: "The photo couldn't come through. Open the app once, then share it again.",
    hi: "फ़ोटो नहीं आ पाई। ऐप एक बार खोलें, फिर दोबारा शेयर करें।",
  },
  install_title: { en: "Check in one tap", hi: "एक टैप में जाँचें" },
  install_body: {
    en: "Install the app. Then in WhatsApp or Messages, tap Share → {app} on any message or screenshot.",
    hi: "ऐप इंस्टॉल करें। फिर WhatsApp या मैसेज में किसी भी मैसेज या स्क्रीनशॉट पर शेयर → {app} दबाएँ।",
  },
  install_btn: { en: "Install app", hi: "ऐप इंस्टॉल करें" },
  install_dismiss: { en: "Not now", hi: "अभी नहीं" },
} satisfies Record<string, { en: string; hi: string }>;

export type StringKey = keyof typeof STRINGS;
