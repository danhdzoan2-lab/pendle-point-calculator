# Pendle Point Calculator

English Pendle point calculator inspired by Pendle Data.

The app fetches live Pendle market data from the public Pendle API, groups markets by point type, and estimates YT point value using editable FDV, allocation, total point, fee, slippage, and underlying yield assumptions.

## Local Run

```powershell
node dev-server.js 4173
```

Then open:

```text
http://127.0.0.1:4173/
```

## Deploy

This is a static site. It can be deployed directly on Vercel from the repository root.
