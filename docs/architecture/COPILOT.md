# AI Copilot

The panel behind the button in the corner. Code: `components/copilot` (screen), `app/api/copilot` (routes), `lib/copilot` (what it can look up and do), `lib/ai` (the AI providers).

## How an answer comes about

1. The browser sends the question. Who is asking comes from the session, the role fresh from the database.
2. The AI gets the question, the last messages of this chat, and a list of look-ups (`lib/copilot/read`). It only gets those of pages this role can open (`lib/access.ts`).
3. Each look-up has two results: `data` goes to the AI, `blocks` (cards, tables, charts) go straight to the screen. The figures on the cards never pass through the AI.
4. The words stream in under them.

## When an AI does not answer

`chatStep` in `lib/ai/chat.ts` goes on by itself, within one question:

| What happens | What it does |
|---|---|
| A model is overloaded (503), silent for 12 seconds, or gone | the next model of the same key. The failed one is asked last for ten minutes, one that is gone for six hours |
| Its limit is reached (429) | with Gemini and Groq the next model, otherwise the next key |
| The model saved with a key does not exist | the usual models of that provider. Settings says so, and the model can be changed there |
| The key is refused, or has no credit | the next key. This one pauses for one hour, or six. The ERP never switches a key off |
| The provider does not serve the address of this server (Google: "User location is not supported") | the next key. This says nothing about the key: another server node or another provider helps |
| No connection | one more try, then the next key |

`lib/copilot/answer.ts` goes from key to key: saved ones that are on, then `GEMINI_API_KEY`. After 90 seconds no new try begins. If nothing helps, the chat says why. Owner and admin see every reason with its code, others only what passes by itself. **Try again** replaces the failed question.

**Settings, API Keys** shows which keys are on, why one failed, and tests one with a short question. The terminal has a line `[ai] provider model: code kind` for every failure, never the key.

Without a working AI key the cards still come, with the reason why there are no words. The ready questions on the first screen never use an AI.

## What goes to the AI provider

The question, the person's first name and role, the page they are on, the last ten messages, and the `data` of the look-ups the question needed: for example names, companies, statuses, dates, titles, notes and amounts.

Never: email addresses, phone numbers and LinkedIn pages of leads and clients, passwords, keys, screenshots. The look-ups leave them out, and those typed into notes are cut out on the way. Of private expenses and loans only totals go out, never a name.

What people type into the chat goes along as it is.

## Changes

`lib/copilot/act`. The AI, or a button on a card, can only make an **offer**. It is saved in `copilotactions` and shown as a card. The press sends the id of the card and nothing else. Then the server checks the role again, checks that nothing changed since, and runs it once. **Undo** works for an hour, with what the server itself saved.

So text in a lead, a note or an email cannot make the Copilot change anything, whatever it says. Answers cannot load pictures or link outside the ERP either, because an address could carry data away.

The work timer is started from the card in the browser, with its own rules and screenshots.

## Adding something

- A look-up: a `readTool` in `lib/copilot/read`, then add it to `ALL` in `index.ts`. `page` decides who gets it. Leave out of `data` what the answer can do without.
- A change: an `action` in `lib/copilot/act/kinds.ts`. `offer` only reads. Return in `before` everything the change depends on.

## Storage

`copilotchats` and `copilotactions` delete themselves 90 days after the last use. Chats are only shown to their owner, and only while they have the role they had then.
