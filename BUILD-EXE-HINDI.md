# Rahul Tally Prime Invoice को Windows EXE बनाएं (बिना PC में software install किए)

1. इस ZIP को extract करने की जरूरत नहीं; GitHub पर नया repository बनाएं।
2. इस ZIP के अंदर `Rahul-Tally-Prime-Invoice--main` फ़ोल्डर की सभी फाइलें repository के root में upload करें (फ़ोल्डर के अंदर की फाइलें, फ़ोल्डर खुद नहीं)।
3. GitHub में **Actions** tab खोलें। पहली बार workflow enable करने के लिए पुष्टि करें।
4. `Build Windows EXE` workflow चुनें और **Run workflow** दबाएं (या `main` branch पर push के बाद अपने-आप चलेगा)।
5. Build पूरा होने पर workflow run खोलें। नीचे **Artifacts** में `Rahul-Tally-Prime-Invoice-Windows-EXE` डाउनलोड करें।
6. डाउनलोड ZIP को अपने Windows PC पर extract करें। उसमें `Rahul-Tally-Prime-Invoice-Setup-1.0.0.exe` मिलेगा।

महत्वपूर्ण:
- GitHub Actions की free minutes/usage limits लागू होती हैं।
- Gemini AI फीचर चलाने के लिए वैध `GEMINI_API_KEY` चाहिए। API key को public repository में कभी न डालें। इस desktop build में AI Studio द्वारा अपने-आप inject होने वाला secret उपलब्ध नहीं होगा; ऐप में AI फीचर के लिए सुरक्षित key configuration/backend की जरूरत पड़ सकती है।
- यह build installer बनाता है; Windows SmartScreen unsigned-app warning दिखा सकता है।
- यह प्रोजेक्ट का desktop packaging setup है; ऐप के सभी फीचर्स की वास्तविक Windows पर जांच build के बाद करें।
