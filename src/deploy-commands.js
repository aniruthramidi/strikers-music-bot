import { REST, Routes, PermissionFlagsBits } from 'discord.js';
import { config, requireConfig, resolveClientId } from './config.js';
import { commandData } from './commands.js';

requireConfig();

// Permissions the bot needs: view/send in text, connect/speak in voice.
const permissions =
  PermissionFlagsBits.ViewChannel |
  PermissionFlagsBits.SendMessages |
  PermissionFlagsBits.EmbedLinks |
  PermissionFlagsBits.Connect |
  PermissionFlagsBits.Speak |
  PermissionFlagsBits.UseVAD;

const rest = new REST().setToken(config.token);

try {
  // CLIENT_ID may be unset (e.g. on FadeHost); Discord can tell us the
  // application id from the bot token itself.
  const clientId = await resolveClientId(() => rest.get(Routes.oauth2CurrentApplication()));
  const invite =
    `https://discord.com/oauth2/authorize?client_id=${clientId}` +
    `&permissions=${permissions}&scope=bot%20applications.commands`;

  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, config.guildId), { body: commandData });
    console.log(`✅ Registered ${commandData.length} slash commands to guild ${config.guildId} (instant).`);
  } else {
    await rest.put(Routes.applicationCommands(clientId), { body: commandData });
    console.log(`✅ Registered ${commandData.length} slash commands globally (can take up to ~1 hour).`);
    console.log('Tip: set GUILD_ID in .env for instant registration while testing.');
  }
  console.log(`\nInvite the bot to your server:\n${invite}`);
} catch (err) {
  console.error('Failed to register commands:', err.message);
  console.error('Check that DISCORD_TOKEN is the bot token of your Discord application.');
  process.exit(1);
}
