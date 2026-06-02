# LC-Browser

A small web app for quickly browsing LeetCode problems locally offline. It includes search with typeahead suggestions and supports searching by problem number or title.

![LC-Browser screenshot](attachments/image.png)

## How to run

### Server (API)

```bash
cd server
npm install
npm run dev
```

The server runs on `http://localhost:5000`.

### Client (web app)

```bash
cd client
npm install
npm run dev
```

Open the Vite URL shown in your terminal (probably `http://localhost:5173`).

## Dataset credit

Problem data is based on the dataset from `https://github.com/neenza/leetcode-problems` (thanks to Aghera Neel R.).