# Smart Receipts Demo

A local receipt organizer demo with real TextIn recognition.

## Run

```bash
node server.js
```

Then open:

```text
http://localhost:4177
```

## TextIn

Credentials are read from `.env.local`. The browser only talks to this local server, so the secret code is not exposed in frontend code.

If your TextIn service uses a different product endpoint, update `TEXTIN_ENDPOINT` in `.env.local` or use the endpoint field in the app.

## Forwarded email import

The email import button can read a real forwarded receipt inbox through IMAP.

Recommended setup:

1. Create a dedicated mailbox, such as `receipts@example.com`.
2. Forward receipt emails into that mailbox.
3. Enable IMAP or create an app password for the mailbox.
4. Add the IMAP settings to `.env.local`.

```text
IMAP_HOST=imap.example.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=receipts@example.com
IMAP_PASSWORD=your_imap_or_app_password
IMAP_MAILBOX=INBOX
IMAP_SEARCH=ALL
IMAP_LIMIT=8
```

This demo reads only the configured forwarding mailbox. It does not request access to a user's personal Gmail or Outlook account.
