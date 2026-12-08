'use strict';
// Pawniac Discord bot: welcome ping, /profile, Guess the player, dead-chat reviver. Runs on GitHub Actions (see .github/workflows/discordbot.yml).
const fs = require('fs'), path = require('path');
const {Client, GatewayIntentBits, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder, Events} = require('discord.js');
const L = require('./logic');

const env = process.env;
const TOKEN = env.DISCORD_TOKEN, GUILD = env.DISCORD_GUILD_ID;
const WELCOME = env.WELCOME_CHANNEL_ID, GUESS = env.GUESS_CHANNEL_ID, CHAT = env.CHAT_CHANNEL_ID;
const GUESS_AT = (env.GUESS_AT_IST || '20:00').split(':'), GUESS_MIN = (+GUESS_AT[0] || 20) * 60 + (+GUESS_AT[1] || 0);
const num = (v, d) => (v === undefined || v === '' || isNaN(+v)) ? d : +v;
const QUIET_H = num(env.QUIET_HOURS, 3), MAX_REVIVES = num(env.MAX_REVIVES_PER_DAY, 8), FROM_H = num(env.REVIVE_FROM_HOUR, 0), TO_H = num(env.REVIVE_TO_HOUR, 24), MIN_GAP_H = num(env.QUIET_HOURS, 3);   // any hour, 3 quiet hours, at most 1 every 3 hours
const RUN_MIN = +env.RUN_MINUTES || 330, CLUE_MS = (+env.CLUE_SECONDS || 30) * 1000;
const DB = 'https://anythingchess-46f24-default-rtdb.firebaseio.com/hb';
if(!TOKEN){ console.error('DISCORD_TOKEN is not set'); process.exit(1); }

const players = L.parsePlayers(fs.readFileSync(path.join(__dirname, 'data/guess_players.txt'), 'utf8'));
const matches = L.buildMatcher(players);
const prompts = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/prompts.json'), 'utf8'));

const client = new Client({intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]});
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------------- /profile ----------------
async function getJson(p){
  const r = await fetch(DB + '/' + p + '.json');
  if(!r.ok) throw new Error('database ' + r.status);
  return r.json();
}
async function resolveName(input){
  const n = String(input || '').trim();
  if(!/^[A-Za-z0-9_]{3,20}$/.test(n)) return null;
  if(await getJson('account/' + n)) return n;
  // not an exact match: look for the same name in a different case
  const lower = n.toLowerCase();
  for(const node of ['profile', 'leaderboard']){
    try{
      const keys = Object.keys((await getJson(node + '?shallow=true')) || {});
      const hit = keys.find(k => k.toLowerCase() === lower);
      if(hit) return hit;
    }catch(e){}
  }
  return null;
}
function flag(code){
  if(!/^[A-Za-z]{2}$/.test(code || '')) return '';
  return String.fromCodePoint(...code.toUpperCase().split('').map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
}
function countryName(code){ try{ return new Intl.DisplayNames(['en'], {type: 'region'}).of(code.toUpperCase()); }catch(e){ return code; } }
async function profileEmbed(name){
  const enc = encodeURIComponent(name);
  const [prof, hb, std, auc, dbl, stats, title, country] = await Promise.all(
    ['profile', 'leaderboard', 'leaderboardStd', 'leaderboardAuc', 'leaderboardDbl', 'stats', 'titles', 'country'].map(n => getJson(n + '/' + enc).catch(() => null)));
  const rate = v => (v && v.games > 0) ? '**' + (Number(v.rating) || 1200) + '** (' + v.games + ' games)' : 'no rated games';
  const rec = k => { const s = (stats || {})[k]; return s ? (s.w | 0) + 'W ' + (s.l | 0) + 'L ' + (s.d | 0) + 'D' : '0W 0L 0D'; };
  const e = new EmbedBuilder().setColor(0x2f6fed).setTitle((title ? title + ' ' : '') + name).setURL('https://pawniac.fun/profile/' + enc + '/')
    .addFields(
      {name: 'Standard', value: rate(std), inline: true},
      {name: 'Hand & Brain', value: rate(hb), inline: true},
      {name: 'Piece Auction', value: rate(auc), inline: true},
      {name: 'Double Move', value: rate(dbl), inline: true},
      {name: 'Records', value: 'Standard ' + rec('std') + '\nHand & Brain ' + rec('hb') + '\nTeam ' + rec('team'), inline: false});
  const bio = prof && prof.bio ? String(prof.bio).slice(0, 160) : '';
  const bits = [];
  if(country) bits.push((flag(country) + ' ' + countryName(country)).trim());
  if(prof && prof.joined) bits.push('Joined ' + new Date(prof.joined).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'}));
  if(bio) e.setDescription(bio);
  if(bits.length) e.setFooter({text: bits.join('  |  ')});
  return e;
}

// ---------------- Guess the player ----------------
let round = null; const recent = [];
function clueEmbed(r){
  const n = r.shown;
  return new EmbedBuilder().setColor(0xf2a900).setTitle('Guess the player: clue ' + n + ' of 6')
    .setDescription('**' + r.clues[n - 1] + '**\n\nGuess right now for **' + L.pointsFor(n) + '** point' + (L.pointsFor(n) === 1 ? '' : 's') + '. Just type the name in this channel.')
    .setFooter({text: r.clues.slice(0, n - 1).map((c, i) => (i + 1) + '. ' + c).join('  |  ') || 'Surname alone is fine.'});
}
async function startRound(channel){
  if(round) return false;
  const player = L.pickPlayer(players, recent); recent.push(player.raw); if(recent.length > 60) recent.shift();
  round = {player, clues: L.makeClues(player), shown: 0, channel, timer: null, done: false};
  await channel.send({embeds: [new EmbedBuilder().setColor(0xf2a900).setTitle('Guess the player').setDescription('A top player is hiding. I will give a clue every ' + Math.round(CLUE_MS / 1000) + ' seconds, six in all. The sooner you guess, the more points you get. First correct answer wins.')]});
  await nextClue();
  return true;
}
async function nextClue(){
  const r = round; if(!r || r.done) return;
  r.shown++;
  await r.channel.send({embeds: [clueEmbed(r)]}).catch(e => log('send failed', e.message));
  r.timer = setTimeout(r.shown < 6 ? nextClue : endRound, CLUE_MS);
}
async function endRound(){
  const r = round; if(!r || r.done) return;
  r.done = true; round = null; clearTimeout(r.timer);
  await r.channel.send('Time is up. Nobody got it. It was **' + r.player.display + '** (' + r.player.title + ', ' + r.player.rating + ').').catch(() => {});
}
async function handleGuess(msg){
  const r = round;
  if(!r || r.done || msg.channelId !== r.channel.id || msg.author.bot || msg.content.length > 60) return;
  if(!matches(r.player, msg.content)) return;
  r.done = true; round = null; clearTimeout(r.timer);
  const pts = L.pointsFor(r.shown);
  await msg.react('✅').catch(() => {});
  await r.channel.send('Correct, ' + msg.author.toString() + '! It was **' + r.player.display + '** (' + r.player.title + ', ' + r.player.rating + '). **+' + pts + '** point' + (pts === 1 ? '' : 's') + ' (clue ' + r.shown + ' of 6).').catch(() => {});
}
async function ranToday(channel){
  const since = L.istMidnight(Date.now());
  const msgs = await channel.messages.fetch({limit: 50});
  return [...msgs.values()].some(m => m.author.id === client.user.id && m.createdTimestamp >= since && m.embeds.some(e => e.title === 'Guess the player'));
}
async function scheduleTick(){
  try{
    if(!GUESS || round) return;
    const hm = L.istHM(Date.now());
    if(hm < GUESS_MIN || hm >= GUESS_MIN + 20) return;
    const ch = await client.channels.fetch(GUESS);
    if(await ranToday(ch)) return;
    log('starting the daily Guess the player');
    await startRound(ch);
  }catch(e){ log('schedule error', e.message); }
}

// ---------------- dead-chat reviver ----------------
const HOT_RE = /^@here \*\*(Hot take|Question):\*\* /;
async function reviveTick(){
  try{
    if(!CHAT) return;
    const now = Date.now(), h = L.ist(now).getUTCHours();
    if(h < FROM_H || h >= TO_H) return;
    const ch = await client.channels.fetch(CHAT);
    const msgs = [...(await ch.messages.fetch({limit: 100})).values()].sort((a, b) => b.createdTimestamp - a.createdTimestamp);
    const last = msgs[0];
    if(last && (last.author.id === client.user.id || now - last.createdTimestamp < QUIET_H * 3600000)) return;
    const mine = msgs.filter(m => m.author.id === client.user.id && HOT_RE.test(m.content));
    if(mine.filter(m => m.createdTimestamp >= L.istMidnight(now)).length >= MAX_REVIVES) return;
    if(mine[0] && now - mine[0].createdTimestamp < MIN_GAP_H * 3600000) return;
    const lastType = mine[0] ? HOT_RE.exec(mine[0].content)[1] : 'Hot take';   // so the first post is a question
    const type = lastType === 'Hot take' ? 'Question' : 'Hot take';
    const bank = prompts[type === 'Hot take' ? 'hot' : 'question'];
    const used = mine.map(m => m.content);
    const fresh = bank.filter(t => !used.some(u => u.indexOf(t) > -1));
    const text = (fresh.length ? fresh : bank)[Math.floor(Math.random() * (fresh.length ? fresh.length : bank.length))];
    const sent = await ch.send({content: '@here **' + type + ':** ' + text, allowedMentions: {parse: ['everyone']}});
    if(type === 'Hot take'){ await sent.react('👍').catch(() => {}); await sent.react('👎').catch(() => {}); }
    log('posted a ' + type);
  }catch(e){ log('revive error', e.message); }
}

// ---------------- wiring ----------------
client.on(Events.GuildMemberAdd, async member => {
  try{
    if(!WELCOME || member.user.bot) return;
    const ch = await client.channels.fetch(WELCOME);
    await ch.send({content: 'Hi ' + member.toString() + '! Welcome to Pawniac\'s Discord server. Hope you enjoy your stay here and on the website.', allowedMentions: {users: [member.id]}});
  }catch(e){ log('welcome error', e.message); }
});
client.on(Events.MessageCreate, m => { handleGuess(m).catch(e => log('guess error', e.message)); });
client.on(Events.InteractionCreate, async i => {
  try{
    if(!i.isChatInputCommand()) return;
    if(i.commandName === 'profile'){
      await i.deferReply();
      const name = await resolveName(i.options.getString('username', true));
      if(!name){ await i.editReply('I could not find that player. Check the username and try again.'); return; }
      await i.editReply({embeds: [await profileEmbed(name)]});
    } else if(i.commandName === 'guess'){
      const ch = GUESS ? await client.channels.fetch(GUESS) : i.channel;
      if(round){ await i.reply({content: 'A round is already running.', ephemeral: true}); return; }
      await i.reply({content: 'Starting a round in ' + ch.toString() + '.', ephemeral: true});
      await startRound(ch);
    }
  }catch(e){
    log('command error', e.message);
    try{ const t = 'Something went wrong. Try again in a moment.'; if(i.deferred || i.replied) await i.editReply(t); else await i.reply({content: t, ephemeral: true}); }catch(x){}
  }
});

client.once(Events.ClientReady, async c => {
  log('logged in as', c.user.tag);
  const cmds = [
    new SlashCommandBuilder().setName('profile').setDescription('Show a Pawniac player profile').addStringOption(o => o.setName('username').setDescription('Pawniac username').setRequired(true)),
    new SlashCommandBuilder().setName('guess').setDescription('Staff: start a Guess the player round now').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  ].map(x => x.toJSON());
  try{
    if(GUILD) await (await c.guilds.fetch(GUILD)).commands.set(cmds); else await c.application.commands.set(cmds);
    log('commands registered');
  }catch(e){ log('command registration failed', e.message); }
  setInterval(scheduleTick, 30000); setInterval(reviveTick, 5 * 60000); setTimeout(reviveTick, 20000);
  // stop cleanly before the GitHub job limit; the workflow starts the next run
  setTimeout(async function bye(){
    if(round){ setTimeout(bye, 15000); return; }
    log('time to hand over to the next run'); await client.destroy(); process.exit(0);
  }, RUN_MIN * 60000);
});
process.on('unhandledRejection', e => log('unhandled', e && e.message));
client.login(TOKEN);
