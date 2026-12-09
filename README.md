# LinkedIn Mood Reply AI (Chrome extension)

LinkedIn ke comment box, reply box, chat box, connection-note box aur post box ke paas ek **✨ AI** button aata hai. Click karo (ya `Alt+Shift+L`) to chat/comment ke bagal mein hi panel khulta hai:

1. Post ka text, author, headline, existing comments, chat history ya profile padh leta hai
2. Post ko analyze karke best mood suggest karta hai (hiring, achievement, sad news, question...)
3. Aap mood chunte ho (16 moods + apna custom mood), length, language, emoji
4. 1-3 drafts banata hai. Edit karo, Shorter / Longer / Redo karo, phir **Insert** dabao
5. Send / Post aap khud dabate ho (extension kabhi auto-send nahi karta)

## Install (2 minute)
1. Chrome mein `chrome://extensions` kholo
2. Upar right mein **Developer mode** ON karo
3. **Load unpacked** dabao aur project folder chuno
4. Settings page khud khulega: provider chuno, API key paste karo, **Test connection** dabao, **Save**
5. linkedin.com kholo, kisi comment/message box par click karo, **✨ AI** dabao

Bina API key ke sirf simple offline templates chalte hain. AI-generated drafts ke liye supported provider ki API key zaroori hai.

## AI Providers & API Configuration

Commenta ko different AI providers ke saath use kiya ja sakta hai, depending on the provider options and API configuration available in the extension:

- **Groq** – Groq API ke saath tested; project mein successfully use hua aur achhe results diye.
- **OpenAI** – OpenAI API.
- **Google Gemini** – Gemini API.
- **Anthropic Claude** – Claude API.
- **Custom API** – apna custom API endpoint configure kiya ja sakta hai, agar woh extension ke supported request format ke compatible ho.

Aap apne use case, API access aur preference ke mutabiq provider select kar sakte hain. Har provider ke liye uski apni API key aur applicable usage limits/pricing ho sakti hai. API key ko kabhi public repository ya source code mein commit na karein.

## Features
- 16 moods: Friendly, Professional, Congratulate, Enthusiastic, Supportive, Empathetic, Thoughtful, Curious, Witty, Grateful, Short & Crisp, Politely Disagree, Motivational, Networking, Soft Outreach, Humble + custom mood
- Comment, reply to a comment, chat message, connection note (300/200 char limit respect), new post
- Languages: match their language, English, Hindi, Hinglish, Urdu, Roman Urdu
- "Polish my draft": aapka likha hua draft mood ke hisaab se sudhaar deta hai
- "My angle": apni baat batao, AI usi ko shaamil karta hai
- Bad news par kabhi cheerful/witty nahi hota
- Existing comments dekhta hai taaki repeat na ho
- Profile (naam, role, voice, avoid-words) taaki aap jaisa sound kare aur jhooth na bole
- History tab, text select karke right-click draft, popup mein quick draft
- Dark mode, draggable panel

## Privacy
API key sirf Chrome local storage mein rehti hai aur background worker se seedha selected provider ko jaati hai. Post text sirf aapke chune hue AI provider ko bheja jaata hai jab aap Generate dabate ho. Apni API key ko kisi ke saath share na karein aur GitHub par commit na karein.

## Limitations
LinkedIn apna HTML badalta rehta hai. Agar kabhi context nahi mile to panel ke "What I read" box mein text paste kar sakte ho; baaki sab chalta rahega.
