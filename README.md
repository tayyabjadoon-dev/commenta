# Commenta 💬

### AI-Powered LinkedIn Comment Generator

Commenta is a browser extension that helps you write relevant LinkedIn comments with the help of AI. Add or use the text of a LinkedIn post, choose the comment mood you want, and generate a response that fits the post and your preferred tone.

The goal is to make writing LinkedIn comments quicker while keeping engagement thoughtful and authentic.

## ✨ Features

- **AI-assisted comment generation** — create comment suggestions based on LinkedIn post content.
- **Comment moods** — choose the mood that best fits the conversation.
- **LinkedIn-focused workflow** — designed to support the LinkedIn browsing experience.
- **Extension popup** — access the extension's main interface.
- **Options page** — configure the settings provided by the extension.
- **Context scripts and background functionality** — separate extension responsibilities into dedicated files and folders.

> The exact features and available comment moods depend on the current implementation in the source code.

## 🎭 Comment Moods

Commenta lets users choose a mood for the generated comment. The selected mood guides the tone and style of the response while the comment should remain relevant to the original LinkedIn post.

Use the moods available in the extension. Review the generated text before posting to make sure it reflects what you actually want to say.

## 📁 Project Structure

The repository keeps the existing project structure:

```text
commenta/
├── content/
├── icons/
├── options/
├── popup/
├── background.js
├── manifest.json
└── README.md
```

| File / Folder | Purpose |
|---|---|
| `content/` | Content-script files used for page interaction. |
| `icons/` | Icons used by the browser extension. |
| `options/` | Extension settings interface and related files. |
| `popup/` | Popup interface shown when opening the extension. |
| `background.js` | Background logic for the extension. |
| `manifest.json` | Extension metadata, permissions, and entry-point configuration. |
| `README.md` | Project overview and setup instructions. |

## 🚀 Installation (Load Unpacked)

1. Clone or download this repository.
2. Open Google Chrome and visit `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select the Commenta project folder that contains `manifest.json`.
6. The Commenta extension should appear in your extensions list.

If you use another Chromium-based browser, follow its instructions for loading an unpacked extension.

## 🧭 How to Use

1. Open LinkedIn and find a post you want to respond to.
2. Open Commenta using the browser's extension toolbar.
3. Follow the extension interface to provide or select the post content.
4. Choose your preferred comment mood.
5. Generate a comment.
6. Review the suggestion and edit it if needed before posting.

The exact interface steps may vary with the current version of the extension.

## 🛠️ Built With

Commenta's repository is organized as a browser extension using JavaScript-based extension files and separate interface folders. Refer to `manifest.json` and the source files for the exact browser compatibility, APIs, and implementation details.

## 🔐 Privacy and Security

- Do not commit API keys, access tokens, or other secrets.
- Keep private configuration out of version control.
- Review the permissions declared in `manifest.json`.
- Review AI-generated text before sharing it.

## 🔮 Possible Future Improvements

- Additional comment moods.
- Multiple comment suggestions.
- Comment length controls.
- More language options.
- Custom mood instructions.
- Improved personalization.

These are ideas for future development, not claims about currently implemented features.

## ⚠️ Disclaimer

Commenta is an independent project and is not affiliated with, endorsed by, or officially connected to LinkedIn.

Users are responsible for reviewing generated comments and following LinkedIn's terms and community guidelines.

## 👨‍💻 Author

**Tayyab Jadoon**

GitHub: [@tayyabjadoon-dev](https://github.com/tayyabjadoon-dev)

## ⭐ Support

If you find Commenta useful, consider giving the repository a star.

---

Made with ❤️ for better LinkedIn engagement.
