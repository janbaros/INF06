# ⌨️ Závodní psaní — lokální síť

Multiplayer závodní psaní na klávesnici pro třídu. Bez registrace, bez reklam.

## Instalace

Potřebuješ nainstalovaný **Node.js** (https://nodejs.org — verze 18+).

```bash
# 1. Přejdi do složky
cd typing-race

# 2. Nainstaluj závislosti (jen poprvé)
npm install

# 3. Spusť server
npm start
```

## Použití

Po spuštění server vypíše adresy do terminálu:

```
🏁 Závodní psaní spuštěno!

   Lokální:  http://localhost:3000
   Hostitel: http://localhost:3000?host=true

   Síť:      http://192.168.1.42:3000         ← pošli žákům tuto adresu
   Hostitel: http://192.168.1.42:3000?host=true
```

### Učitel (hostitel)
- Otevři odkaz s `?host=true`
- Počkej, než se žáci připojí
- Vyber obtížnost, téma (nebo napiš vlastní text)
- Klikni **▶ Spustit závod**
- Po závodě klikni **🔄 Nové kolo**

### Žáci
- Otevřou odkaz **bez** `?host=true` (ten z řádku „Síť")
- Zadají své jméno a kliknou Vstoupit
- Čekají na start od učitele

## Přizpůsobení

Texty k opisování najdeš v souboru `server.js` v objektu `TEXTS`.
Přidej libovolné téma nebo obtížnost.

## Technologie
- Node.js + Express (web server)
- Socket.io (real-time komunikace)
- Čisté HTML/CSS/JS (žádný framework)
