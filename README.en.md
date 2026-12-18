# PII Guard

[日本語](README.md) | **English**

A Chrome extension that finds personal information and numbers you would not want to leave your company in the text you are about to send to a generative AI chat, and replaces them with placeholders before they are sent.

> PII Guard does not find every piece of personal data. Check the message yourself before you send it.

By default, all detection runs inside your browser. What you type is never sent to the developer or to any third-party server.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/pii-guard/bkgalenjdoegfmomajjngbegpjmokejm)**

![When you send on Manus, a review sidebar opens on the right. An email address, a phone number, a person's name and a company name are listed as items to mask, with a preview of the text that will actually be sent below](docs/store-screenshots/store-01-manus-light.png)

## Contents

- [Supported services](#supported-services)
- [How to use](#how-to-use)
- [What it finds](#what-it-finds)
- [Attachments](#attachments)
- [Settings](#settings)
- [Optional features](#optional-features)
- [Privacy](#privacy)
- [Updating](#updating)
- [FAQ](#faq)
- [Known limitations](#known-limitations)
- [Reporting issues and requests](#reporting-issues-and-requests)
- [License](#license)
- [Changelog](#changelog)

## Supported services

| Service | URLs | How you review before sending |
|---|---|---|
| ChatGPT | `https://chatgpt.com/*`, `https://*.openai.com/*` | The extension's own input box, laid over ChatGPT's |
| Claude | `https://claude.ai/*`, `https://*.claude.com/*` | Review sidebar |
| Gemini | `https://gemini.google.com/*` | Review sidebar |
| Manus | `https://*.manus.im/*` | Review sidebar |

It does nothing on any other site. It is tested on Google Chrome.

## How to use

It works as soon as it is installed; there is nothing to configure. Reload any tab of a supported service that was already open before you installed it.

### ChatGPT

An input box provided by the extension is laid over ChatGPT's own. It looks almost the same as ChatGPT's.

1. Write as usual. The page cannot read your draft, and nothing is sent to ChatGPT while you type.
2. Send with Enter or the send button. Shift + Enter inserts a new line.
3. If personal information is found, you are asked "個人情報が N 件見つかりました。マスキングして送信しますか?" (N items of personal information found; mask and send?). Press "マスキングして送信" (mask and send) and only the masked text reaches ChatGPT. Press "やめる" (cancel) to go back to your draft without sending.

If the text could not be sent, your draft is kept and the reason is shown under the input box. If you send while ChatGPT is still writing an answer, nothing is sent and your draft is kept; send again once the answer is finished.

### Claude, Gemini and Manus

1. Write in the service's input box and send as usual.
2. A review sidebar opens on the right. Check what will be masked and press "選択したものをマスクして送信" (mask the selected items and send).

Press "キャンセル" (cancel) to stop sending. On the keyboard, Enter sends and Esc cancels.

#### What you can do in the sidebar

- Switch each item between masked and sent as is. Items sent as is get a green line on the right edge.
- Filter the items by severity (Critical, High, Medium, Low) with the tabs.
- See the exact text that will be sent in the preview at the bottom.
- Press "✖ 除外" (exclude) on an item to stop masking that word from then on.
- Select text in the chat and drag it onto the sidebar to always mask that word. You choose its kind (person, company and so on) when you add it.

In sentences that contain words such as 「機密」, 「未公開」 or "confidential", person, company and amount items are locked. Press and hold an item to unlock it. The slider at the top of the sidebar sets how long you need to hold.

### The icon by the input box

A PII Guard icon appears next to the input box of each supported service. Press it to switch masking on and off. When it is off, the icon turns grey with a slash, and text is sent without masking.

On ChatGPT it sits in the row of buttons under the input box; on the other services it appears to the right of the input box.

Even when it is off, the icon turns yellow if the text in the input box looks like it contains personal information. Press the yellow icon to see what was found and choose "オンにする" (turn on) or "マスキングする" (mask now). "マスキングする" masks this once and leaves masking off. The check while it is off also runs on your device; the text is not sent anywhere.

## What it finds

| Kind | Examples |
|---|---|
| Contact details | Phone numbers, email addresses, postal addresses, postcodes |
| Names | Japanese names and their kana readings, English names |
| Identifying numbers | My Number, driver's licence numbers, passport numbers, social security numbers of other countries |
| Financial | Credit card numbers, bank accounts, IBAN, crypto wallet addresses |
| Company and business | Company names, corporate numbers, invoice registration numbers, employee, customer, contract, purchase order and invoice numbers |
| Credentials | API keys (more than 30 token formats), passwords, private keys, database connection strings, cookies |
| Internal network | IP addresses, MAC addresses, internal host names |
| Other | Dates of birth, ages, gender, names of schools and nurseries, device identifiers |

Full-width digits, digits separated by spaces one at a time, and password settings written in upper case are also covered.

### Business figures

Price revision rates, quotes, budgets, rates, discounts and shareholding ratios are masked too.

Percentages are judged by their context. Only those near topics such as price increases, gross margins or fees are masked; program settings and published tax rates are left as they are.

### Sentences that are confidential by content

When a sentence is confidential because of what it says, not how it is written (an unannounced price increase, an ongoing acquisition), a notice is shown.

- The whole sentence is not masked, because that would also remove what you want to ask.
- Company names, amounts, names and so on in the sentence are masked as usual.
- Rates, multiples and amounts such as 「500万」 in such sentences are masked regardless of the topic.
- The reason for the notice (the topic, or wording that marks something as unannounced) is shown too.

Heavily reworded sentences may be missed.

### Guarding other traffic

If names or contact details found in what you wrote are about to leave the page in some other request (analytics and the like), they are masked or the request is stopped. If a service changes how it sends messages, the extension stops the request rather than letting it through.

## Attachments

Choosing a file, dragging it in and pasting it are all handled the same way.

- Text files are replaced with a copy whose contents and file name are masked before they are handed to the service. Shift_JIS (common in Japanese CSV files) and UTF-16 text can be read.
- Files that cannot be rewritten, such as images and PDFs, need your confirmation before they are attached while masking is on. If you attach one as is, the icon turns yellow to tell you.

## Settings

Press the PII Guard icon in the toolbar to open the popup. Open the settings page from "⚙ 詳細設定 / 除外リスト管理" (advanced settings / exclusion list) in the popup.

| Item | Where | What it does |
|---|---|---|
| マスキングを有効化 (enable masking) | Popup | Pauses the extension |
| 送信前に確認 (confirm before sending) | Popup, settings | When off, text is masked and sent without the sidebar |
| UI モード (UI mode) | Popup, settings | Sidebar (recommended) or a modal in the middle of the screen |
| このタブのマスク件数 (masked in this tab) | Popup | How many items were masked in the current tab |
| マスキング除外リスト (exclusion list) | Settings | Add and remove words that are never masked; export and import them as JSON. "テンプレートを保存" (save template) saves a sample file in the format the import reads |
| ログ (log) | "ログ" tab of the settings | What the extension did (masked, blocked, could not send, and so on) over the last 14 days |
| ML 検出 (ML detection) | Settings | See "Optional features" |
| LLM 補助検出 (LLM-assisted detection) | Settings | See "Optional features" |

### Activity log

The "ログ" tab of the settings page shows, day by day, what the extension did. It helps when a message cannot be sent or something is not masked as you expected.

- It keeps only the time, the kind of event, counts, reasons, and host names of sites and destinations. It never keeps the text you typed, the values found, file names or the content of what was sent.
- Entries older than 14 days are deleted automatically. "すべて消す" (clear all) deletes them at any time.
- "コピー" (copy) copies the log. Paste it when you report a problem.

## Optional features

Both are off by default. When you turn one on, the browser asks for permission to connect. Nothing is sent unless you allow it.

### Find names, places and organisations with an in-browser language model

A small language model that recognises names, places and organisations from context, beyond what dictionaries and patterns can find. It runs inside your browser.

- When turned on, it downloads the model (about 135 MB) from Hugging Face once.
- The model is stored in your browser and works offline from then on.
- The download only tells Hugging Face which files to fetch. Your text is never included.

### Use an LLM you run yourself

Point the extension at an LLM running on your own PC or on a server in your organisation to add context-aware detection. Anything with an OpenAI-compatible API works, such as Ollama, LM Studio and llama.cpp. Your text is sent only to the server you specify.

An example with Ollama in Docker:

```bash
docker run -d --name ollama -p 127.0.0.1:11434:11434 -v ollama:/root/.ollama \
  -e OLLAMA_ORIGINS=chrome-extension://bkgalenjdoegfmomajjngbegpjmokejm \
  ollama/ollama
docker exec ollama ollama pull qwen3:4b
```

`OLLAMA_ORIGINS` lets this extension call Ollama. Only PII Guard is allowed here.

Then, on the settings page:

1. Turn on "LLM 補助検出を有効化" (enable LLM-assisted detection).
2. Enter `http://localhost:11434` as "エンドポイント URL" (endpoint URL) and press "接続確認" (test connection).
3. Choose the "使用モデル" (model). For Japanese, `qwen3:4b` or larger is recommended. On a PC without a GPU, the models marked "超軽量" (ultra-light) at the top of "推奨モデル" (recommended models), `qwen2.5:0.5b`, `qwen3:0.6b` and `gemma3:1b`, run on the CPU alone.

There are two modes. "検出補助" (detection assist) adds the LLM's findings to the extension's own. "AI 置換 (実験的)" (AI rewrite, experimental) lets the LLM rewrite the whole text. If the LLM is slow, increase "タイムアウト (ms)" (timeout).

## Privacy

| Data | Where it goes |
|---|---|
| The text you type and the detection results | Processed only inside your browser. Sent to the server you specify only when LLM-assisted detection is on |
| The masked text | Reaches the AI service you chose to send it to, the same as any normal message |
| Settings, the exclusion list, words to always mask | Stored only in your browser, and removed when you remove the extension |
| Values found in what you wrote | Kept in browser memory for at most 30 minutes, to guard other traffic. Gone when you close the browser |
| The activity log | Stored only in your browser and deleted after 14 days. It contains no text or values |
| The ML detection model | Downloaded from Hugging Face when you turn it on |

There is no usage tracking and nothing is sent to the developer. See the [privacy policy](browser-extension/PRIVACY.md) for details.

## Updating

Chrome updates extensions automatically, but it can take from a few hours to a day. To update right away:

1. Type `chrome://extensions` in the address bar.
2. Turn on "Developer mode" at the top right.
3. Press "Update" in the bar that appears.
4. Reload the open tabs of the supported services.

Your settings and exclusion list are kept across updates. **Removing the extension and installing it again deletes the exclusion list too.** To keep it, export it first with "JSON でエクスポート" (export as JSON) on the settings page.

## FAQ

**Nothing happens when I send, or Enter does not send.**

First check that the version shown in the popup is the latest (if it is not, update it as described in [Updating](#updating)). Right after installing or updating, reload the tabs that were open. If that does not help, report it with the contents of the "ログ" tab.

**The sidebar does not open.**

On ChatGPT there is no sidebar; you review in the input box laid over ChatGPT's. If it does not open on Claude, Gemini or Manus, check in the popup that "マスキングを有効化" and "送信前に確認" are both on.

**A word I do not want masked is selected every time.**

Press "✖ 除外" on the item in the sidebar, or add the word to the exclusion list on the settings page. This suits company names, project names and your own name.

**A word I want masked is not found.**

Select the word in the chat and drag it onto the sidebar. It will always be masked from then on. If many names are missed, try the in-browser language model (ML detection).

**Does it mask personal information in the AI's replies?**

No. Only what you send, including attachments, is covered.

**Does it find every piece of personal information?**

No. It can both miss things and flag things that are not personal information. Check the text before you send it.

## Known limitations

- Text inside images and PDFs cannot be masked. While masking is on, you are asked before they are attached.
- The AI's replies are not covered.
- Surnames are found from a dictionary of the 50 most common ones. Other names are found when there is a clue such as an honorific (「様」, 「さん」) or a label like 「氏名:」, or when ML detection is on.
- Percentages are masked only near business topics or inside confidential sentences.
- When a supported service changes its page layout, the input box or the icon may be out of place. Please report it if you see this.

## Reporting issues and requests

Use [Issues](https://github.com/sna4i/pii-guard/issues).

Issues are public. Do not paste text that was missed as is; replace names and numbers with made-up ones first. The "ログ" tab contains no text or values, so you can paste it as is.

## License

PII Guard is released under the [Apache License 2.0](LICENSE). Copyright 2026 sna4i

The licenses of the bundled components (transformers.js, ONNX Runtime) are listed in [THIRD_PARTY_NOTICES.txt](browser-extension/THIRD_PARTY_NOTICES.txt).

## Changelog

See the [changelog](browser-extension/CHANGELOG.md) (Japanese) for the changes in each version.
