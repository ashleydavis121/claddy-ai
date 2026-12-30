# Claddy AI - online version

A website made only of HTML, CSS and JavaScript. No server, no installation, no build step. Upload the folder and it works.

## Put it online

1. Unzip the folder.
2. Upload everything inside `claddy-online` to any web host that serves plain files over https. With Netlify Drop, Cloudflare Pages or similar you can drag the whole folder in. Ordinary web hosting works too: put the files in the public folder.
3. Open your address. `index.html` is the start page.

Opening `index.html` by double-clicking does not work. Browsers only run this kind of page from a web address.

## Claddy's own AI

Claddy AI does not use Claude, ChatGPT or any AI company. The AI is an open model that runs inside each visitor's browser, on their own computer.

- Each visitor opens **AI Models** and presses Download once (about 0.5, 1 or 2.5 GB). After that it is kept in their browser.
- It needs an up-to-date Chrome or Edge on a computer with a reasonable graphics chip. Recent Safari and Firefox may also work.
- The models are Qwen3 0.6B, 1.7B and 4B, under the Apache 2.0 licence, which allows commercial use. They were trained by the Qwen team, not by you or Claddy AI, so do not advertise them as a model you trained.
- Models this small make more mistakes than the biggest AI services. They suit chat, writing help and simple web pages.

The model files come from huggingface.co and raw.githubusercontent.com the first time. To serve the model files yourself, copy them to your own storage and set `modelFiles` in `js/config.js`.

### Stronger AI: run your own AI server

Rent or own a computer with a good graphics card, run Ollama, llama.cpp or vLLM on it with a larger open model, and put its https address and model name in `js/config.js` (`aiServer`, `aiServerModel`). Every visitor then uses your server and downloads nothing. The server must allow your website's address (in Ollama, the `OLLAMA_ORIGINS` setting). The address is visible to visitors, so add a rate limit in front of it.

## Settings for you, the owner: `js/config.js`

AI server, your own copy of the model files, a picture-making server, and a payment link for Claddy AI Pro. Everything in this file can be seen by visitors, so never put a password or secret key in it.

## What to know

- **Work is saved in each visitor's browser**, on that device only. Settings has Download backup and Restore backup.
- **There are no customer accounts, logins or paid-plan checks.** Those need a server. The payment button only opens your payment link.
- **Private links** carry the project inside the link. With a password the project is encrypted. A link cannot be changed or taken back after you share it, and very large projects do not fit. The expiry is checked by the page that opens the link, so treat it as a courtesy, not strong protection.
- **Web Search** uses Wikipedia. **Live voice typing** uses the speech service built into the browser, which in some browsers is run by the browser's maker.
- Pictures cannot be read by the AI, and AI picture-making needs your own picture server. The design studio works without one.

## Folders

| Folder | What is in it |
|---|---|
| `index.html`, `view.html` | The app, and the page that opens private links |
| `css/` | Styles |
| `js/pages/` | One file for each page |
| `js/online/` | Saving, the AI, Live Preview, private links and file exports |
| `js/vendor/` | Open-source libraries, each with its licence |
| `assets/` | The dragon, icons and fonts |
