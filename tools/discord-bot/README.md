# Pawniac Discord bot

Features: welcome ping, `/profile <username>`, Guess the player (daily, plus `/guess` for staff), and a dead-chat reviver (a hot take or a question with an @here after a quiet spell).
It runs on GitHub Actions (`.github/workflows/discordbot.yml`): about 5.5 hours per run, the next run waits and starts when the last one stops. Expect a gap of about a minute at each restart.

## One-time setup
1. https://discord.com/developers/applications > New Application > Bot. Press Reset Token and copy it.
2. On the same Bot page, turn on **Server Members Intent** and **Message Content Intent**.
3. OAuth2 > URL Generator: scopes `bot` and `applications.commands`. Permissions: View Channels, Send Messages, Embed Links, Add Reactions, Read Message History, Mention Everyone. Open the URL and add the bot to your server.
4. In the GitHub repo: Settings > Secrets and variables > Actions.
   - Secret: `DISCORD_TOKEN` (the token). Never paste it anywhere else.
   - Variables: `DISCORD_GUILD_ID`, `WELCOME_CHANNEL_ID`, `GUESS_CHANNEL_ID`, `CHAT_CHANNEL_ID`.
   - Optional variables: `GUESS_AT_IST` (default `20:00`), `QUIET_HOURS` (default 3), `MAX_REVIVES_PER_DAY` (default 2).
   (In Discord: Settings > Advanced > Developer Mode, then right-click a server or channel > Copy ID.)
5. Actions tab > Discord bot > Run workflow.

## Notes
- Hot takes and questions are in `data/prompts.json`. The players for Guess the player are in `data/guess_players.txt`.
- The reviver posts at any hour, after 3 quiet hours, at most one every 3 hours, and never twice in a row. It starts with a question, then alternates with a hot take. To limit the hours or the number a day, set the variables `REVIVE_FROM_HOUR`, `REVIVE_TO_HOUR` (India time) and `MAX_REVIVES_PER_DAY`.
- `node test.js` checks the clue and name-matching logic.
