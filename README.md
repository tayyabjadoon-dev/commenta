# Commenta — AI-Powered LinkedIn Comment & Reply Assistant

Commenta is a Chrome extension that helps you write thoughtful, natural-sounding comments and replies on LinkedIn. It brings an AI writing assistant directly into your LinkedIn workflow, so you can create a response that fits the conversation without losing your personal voice.

With a single click—or the `Alt+Shift+L` shortcut—you can open the Commenta assistant beside supported LinkedIn text fields.

## How It Works

1. **Understands the context** — Reads relevant post content, author details, existing comments, chat history, or profile information.
2. **Suggests a suitable mood** — Analyzes the context and can recommend an appropriate comment mood.
3. **Lets you personalize your response** — Choose a mood, response length, language, and emoji preference, or create a custom mood.
4. **Generates draft options** — Get 1–3 suggestions, then edit, shorten, expand, or regenerate them.
5. **Keeps you in control** — Insert the response when it feels right. Commenta never automatically sends or publishes anything on your behalf.

## Key Features

- **16 Comment Moods:** Friendly, Professional, Congratulate, Enthusiastic, Supportive, Empathetic, Thoughtful, Curious, Witty, Grateful, Short & Crisp, Politely Disagree, Motivational, Networking, Soft Outreach, and Humble.
- **Custom Moods:** Create a mood that matches the tone you want.
- **Multiple LinkedIn Use Cases:** Draft comments, replies, chat messages, connection notes, and posts.
- **Multiple Languages:** Match the original language or choose English, Hindi, Hinglish, Urdu, or Roman Urdu.
- **Polish My Draft:** Improve your own draft while keeping the selected mood in mind.
- **My Angle:** Add your own perspective or key points to guide the generated response.
- **Context-Aware Suggestions:** Use existing comments to help avoid repetitive responses.
- **Personal Voice:** Add profile details and writing preferences to make suggestions feel more like you.
- **Conversation History:** Revisit previous drafts.
- **Quick Access:** Generate a draft from selected text using the right-click menu or use the popup for a quick draft.
- **Comfortable Interface:** Includes dark mode and a draggable assistant panel.

## AI Providers & API Support

Commenta is designed to work with different AI providers, giving you the flexibility to choose the service that best fits your needs.

Depending on the provider configuration supported by your setup, you can connect:

- **Groq** — Successfully tested with the Groq API during development, delivering very good results.
- **OpenAI** — Connect using an OpenAI API key.
- **Google Gemini** — Use the Gemini API.
- **Anthropic Claude** — Use the Claude API.
- **Custom API** — Configure your own API endpoint when it is compatible with Commenta's supported request format.

You can choose a provider based on your preferences, API access, and usage requirements. Each provider may have its own pricing, rate limits, and terms.

**Note:** You must provide your own API key for the provider you choose. Never share your API key or commit it to a public repository.

## Installation

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the Commenta project folder.
5. Open the extension's settings, choose an available provider, enter your API key, and use **Test connection**.
6. Save your settings, visit LinkedIn, and click the **✨ AI** button beside a supported text field.

Basic offline templates may be available without an API key. AI-powered generation requires a valid API key from a supported provider.

## Privacy & User Control

Your API key is stored in Chrome's local storage and is used by the extension's background worker to communicate with your selected provider. Relevant text is sent to that provider when you request AI generation.

Commenta does not automatically publish or send generated content. You review and insert the response yourself, and you remain in control of what gets posted.

## Known Limitations

LinkedIn may update its page structure, which can affect how extensions detect text fields and read page context. If Commenta cannot detect the relevant context, you can paste the text into the **What I read** field and continue generating a draft.

---

**Built to make meaningful LinkedIn conversations easier—one thoughtful response at a time.**
