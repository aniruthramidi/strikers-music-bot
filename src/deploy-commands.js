import { REST, Routes, PermissionFlagsBits } from 'discord.js';
import { config, requireConfig } from './config.js';
import { commandData } from './commands.js';

requireConfig();

// Permissions the bot needs: view/send in text, connect/speak in voice.
const permissions =
  PermissionFlagsBits.ViewChannel |
  PermissionFlagsBits.SendMessages |
  PermissionFlagsBits.EmbedLinks |
  PermissionFlagsBits.Connect |
  PermissionFlagsBits.Speak |
  PermissionFlagsBits.UseVoiceActivity;

const invite =
  `https://discord.com/oauth2/authorize?client_id=${config.clientId}` +
  `&permissions=${permissions}&scope=bot%20applications.commands`;

const rest = new REST().setToken(config.token);

try {
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commandData });
    console.log(`✅ Registered ${commandData.length} slash commands to guild ${config.guildId} (instant).`);
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body: commandData });
    console.log(`✅ Registered ${commandData.length} slash commands globally (can take up to ~1 hour).`);
    console.log('Tip: set GUILD_ID in .env for instant registration while testing.');
  }
  console.log(`\nInvite the bot to your server:\n${invite}`);
} catch (err) {
  console.error('Failed to register commands:', err.message);
  console.error('Check DISCORD_TOKEN and CLIENT_ID in .env match the same Discord application.');
  process.exit(1);
}
