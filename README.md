# 🎵 STRIKERS Music Bot

A Hade-style Discord music bot for **STRIKERS HOMETOWN**, built with Node.js + discord.js.
Slash commands, queue, loop, shuffle, volume boost — the works.

## Commands

| Command | What it does |
|---|---|
| `/play <song or link>` | Play / add to queue. Song name search, YouTube video & playlist, Spotify track/playlist/album, SoundCloud, or direct `.mp3`/`.ogg` link |
| `/queue` | Show what's playing and what's next |
| `/nowplaying` | Current track with progress bar |
| `/skip` | Skip current track |
| `/pause` / `/resume` | Pause / resume |
| `/stop` | Stop, clear queue, leave voice |
| `/volume <0-150>` | Set volume (boost up to 150%) |
| `/loop [off\|track\|queue]` | Loop mode (no choice = cycle) |
| `/shuffle` | Shuffle upcoming tracks |
| `/remove <position>` | Remove a track by its `/queue` number |
| `/leave` | Leave voice |
| `/help` | Command list |

The bot also leaves automatically when everyone leaves voice, or 2 minutes after the queue ends.

## Setup (5 minutes)

### 1. Create the Discord bot
1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) → **New Application** → name it (e.g. `STRIKERS Music`).
2. Left sidebar → **Bot** → **Add Bot**.
3. On the Bot page, click **Reset Token** and copy the token. **This is your password — never share it or commit it.**
4. Left sidebar → **General Information** → copy the **Application ID**.

> No privileged intents are needed. This bot only uses Guilds + Voice States.

### 2. Configure
```bash
cd strikers-music-bot
cp .env.example .env
```
Fill `.env`:
```ini
DISCORD_TOKEN=your-bot-token
CLIENT_ID=your-application-id
GUILD_ID=your-server-id        # optional but recommended while testing
```
To get your server ID: Discord Settings → Advanced → enable **Developer Mode**, then right-click your server icon → **Copy Server ID**. With `GUILD_ID` set, slash commands appear instantly in that server; without it they register globally and can take up to ~1 hour.

### 3. Install, deploy commands, run
```bash
npm install
npm run deploy   # registers slash commands + prints the invite link
npm start
```
Open the invite link printed by `npm run deploy`, pick your server, and authorize. The bot asks only for: View Channel, Send Messages, Embed Links, Connect, Speak, Use Voice Activity.

Then join a voice channel and try:
```
/play tum hi ho
/play https://www.youtube.com/watch?v=...
/queue
/loop queue
```

## Optional: Spotify links
Spotify never streams audio to bots directly — like Hade, this bot reads the song names from a Spotify link and plays the YouTube match. That lookup needs Spotify API credentials:

1. Create an app at [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) → copy Client ID + Secret.
2. Get a refresh token (any Spotify OAuth helper; scope `playlist-read-private` is enough).
3. Put `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN` in `.env` and restart.

Without them everything else still works; Spotify links just reply with a setup hint.

## Tests
```bash
npm test
```
Queue rules (loop/skip/shuffle/volume), formatting, input classification (YouTube/Spotify/SoundCloud/direct/search) and command definitions are unit-tested with Node's built-in test runner — no token or network needed.

## Project layout
```
src/
  index.js           client, login, auto-leave when voice empties
  deploy-commands.js register slash commands + print invite link
  commands.js        slash command definitions + handlers
  session.js         per-server voice connection + audio player
  queue.js           pure queue logic (loop/skip/shuffle/volume)
  resolver.js        song name / YouTube / Spotify / SoundCloud / direct link -> tracks + streams
  embeds.js          black/silver embeds
  utils.js           duration, progress bar, shuffle helpers
  config.js          .env loading
tests/               node:test suites
```

## Notes & honest limits
- **Hosting:** the bot runs wherever you run `npm start` (your PC, a VPS, Railway/Render-style host). It must stay running to play music; closing the terminal stops it. Use a process manager (`pm2 start src/index.js`) on a server.
- **YouTube changes:** playback uses `play-dl`. If YouTube changes its internals, update with `npm update play-dl`. Age-restricted/private videos won't play.
- **YouTube bot-check:** on some networks (especially VPS/datacenter IPs) YouTube replies "Sign in to confirm you're not a bot" and streams fail, while search still works. This was reproduced from a cloud VM during development. Running the bot on a home internet connection normally avoids it; SoundCloud and direct audio links are unaffected either way.
- **Playlists** are capped at 50 tracks per `/play` to keep things snappy.
- One queue per server; different servers are fully independent.
- Never commit `.env`. If your token leaks, reset it in the Developer Portal immediately.

## Requirements
Node.js 18+ (developed on Node 24). `ffmpeg` is bundled via `ffmpeg-static` — nothing extra to install.
