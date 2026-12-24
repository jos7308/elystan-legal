require("dotenv").config();
const {
  Client, GatewayIntentBits, Partials, Events,
  SlashCommandBuilder, REST, Routes, PermissionFlagsBits,
  ChannelType, EmbedBuilder
} = require("discord.js");

const {
  DISCORD_TOKEN, CLIENT_ID, GUILD_ID, LOG_CHANNEL_ID,
  WELCOME_CHANNEL_ID, GOODBYE_CHANNEL_ID
} = process.env;
const CREATE_VOICE_CHANNEL_ID = process.env.CREATE_VOICE_CHANNEL_ID || "1585282487582593165";
const TEMP_VOICE_CATEGORY_ID = process.env.TEMP_VOICE_CATEGORY_ID || "1585250605713195141";

if (!DISCORD_TOKEN || !CLIENT_ID) {
  console.error("Faltan DISCORD_TOKEN o CLIENT_ID en las variables de entorno.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildVoiceStates
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember]
});

const commands = [
  new SlashCommandBuilder().setName("ping").setDescription("Comprueba si ELYSTAN está funcionando."),
  new SlashCommandBuilder().setName("ayuda").setDescription("Muestra los comandos disponibles."),
  new SlashCommandBuilder().setName("configurar-logs").setDescription("Muestra cómo configurar los registros.").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("limpiar").setDescription("Elimina mensajes recientes de este canal.")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Cantidad de mensajes (1 a 50).").setMinValue(1).setMaxValue(50).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
].map(c => c.toJSON());

async function sendToChannel(guild, channelId, payload) {
  if (!channelId) return;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (channel && channel.isTextBased()) await channel.send(payload).catch(() => {});
}

async function sendLog(guild, embed) {
  await sendToChannel(guild, LOG_CHANNEL_ID, { embeds: [embed] });
}

client.once(Events.ClientReady, async c => {
  console.log(`ELYSTAN conectado como ${c.user.tag}`);
  if (GUILD_ID) {
    const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log("Comandos registrados en el servidor indicado.");
  } else {
    console.log("Define GUILD_ID para registrar los comandos del servidor.");
  }
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === "ping") {
    return interaction.reply({ content: "💚 ¡ELYSTAN está activo!", ephemeral: true });
  }
  if (interaction.commandName === "ayuda") {
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0xB9E8D2).setTitle("💚 ELYSTAN BOT")
        .setDescription("Comandos disponibles")
        .addFields(
          { name: "/ping", value: "Comprueba si el bot está activo." },
          { name: "/ayuda", value: "Muestra esta ayuda." },
          { name: "/configurar-logs", value: "Muestra cómo configurar registros." },
          { name: "/limpiar cantidad", value: "Elimina entre 1 y 50 mensajes." }
        ).setFooter({ text: "ELYSIAN • Comunidad" })],
      ephemeral: true
    });
  }
  if (interaction.commandName === "configurar-logs") {
    return interaction.reply({
      content: "Configura LOG_CHANNEL_ID en las variables del alojamiento para activar los registros.",
      ephemeral: true
    });
  }
  if (interaction.commandName === "limpiar") {
    const amount = interaction.options.getInteger("cantidad", true);
    if (!interaction.channel || !interaction.channel.isTextBased() || !interaction.channel.bulkDelete) {
      return interaction.reply({ content: "Este comando solo funciona en canales de texto compatibles.", ephemeral: true });
    }
    await interaction.deferReply({ ephemeral: true });
    const deleted = await interaction.channel.bulkDelete(amount, true).catch(() => null);
    if (!deleted) return interaction.editReply("No pude borrar los mensajes. Comprueba mis permisos y que los mensajes tengan menos de 14 días.");
    return interaction.editReply(`Eliminé ${deleted.size} mensajes.`);
  }
});

client.on(Events.GuildMemberAdd, async member => {
  const welcome = new EmbedBuilder().setColor(0xB9E8D2)
    .setTitle("💚 ¡Bienvenido/a a ELYSIAN!")
    .setDescription(`¡Hola ${member}! Qué bueno tenerte aquí. Lee las reglas y disfruta de la comunidad.`)
    .setThumbnail(member.user.displayAvatarURL())
    .setFooter({ text: "ELYSIAN • Comunidad" }).setTimestamp();
  await sendToChannel(member.guild, WELCOME_CHANNEL_ID, { embeds: [welcome] });
  await sendLog(member.guild, new EmbedBuilder().setColor(0xB9E8D2).setTitle("Miembro nuevo")
    .setDescription(`${member.user.tag} se unió al servidor.`).setTimestamp());
});

client.on(Events.GuildMemberRemove, async member => {
  const goodbye = new EmbedBuilder().setColor(0x8DB8E8)
    .setTitle("Hasta pronto 💙")
    .setDescription(`**${member.user?.tag || "Un miembro"}** salió de ELYSIAN. ¡Esperamos volver a verte!`)
    .setTimestamp();
  await sendToChannel(member.guild, GOODBYE_CHANNEL_ID, { embeds: [goodbye] });
  await sendLog(member.guild, new EmbedBuilder().setColor(0x8DB8E8).setTitle("Miembro salió")
    .setDescription(`${member.user?.tag || member.id} salió del servidor.`).setTimestamp());
});

client.on(Events.GuildBanAdd, ban => {
  sendLog(ban.guild, new EmbedBuilder().setColor(0xE89AAB).setTitle("Miembro baneado")
    .setDescription(`${ban.user.tag} fue baneado.`).setTimestamp());
});

client.on(Events.MessageDelete, message => {
  if (!message.guild || message.author?.bot) return;
  sendLog(message.guild, new EmbedBuilder().setColor(0xE8C58D).setTitle("Mensaje eliminado")
    .setDescription(`Canal: <#${message.channelId}>\\nAutor: ${message.author?.tag || "No disponible"}`).setTimestamp());
});

// Salas temporales: al entrar al canal disparador, crea una sala privada y mueve a la persona.
// La sala se elimina automáticamente cuando se queda vacía.
const temporaryRooms = new Set();
client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
  const member = newState.member || oldState.member;
  if (!member || member.user.bot) return;

  if (newState.channelId === CREATE_VOICE_CHANNEL_ID && oldState.channelId !== newState.channelId) {
    const guild = newState.guild;
    try {
      const room = await guild.channels.create({
        name: `🔊 ${member.user.username}`,
        type: ChannelType.GuildVoice,
        parent: TEMP_VOICE_CATEGORY_ID,
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
          { id: member.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers] },
          { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers] }
        ],
        reason: `Sala temporal creada para ${member.user.tag}`
      });
      temporaryRooms.add(room.id);
      await member.voice.setChannel(room).catch(async () => {
        await room.delete("No se pudo mover al usuario a su sala temporal").catch(() => {});
        temporaryRooms.delete(room.id);
      });
    } catch (error) {
      console.error("No se pudo crear la sala temporal:", error.message);
    }
  }

  if (oldState.channelId && temporaryRooms.has(oldState.channelId)) {
    const oldChannel = oldState.channel;
    if (oldChannel && oldChannel.members.size === 0) {
      await oldChannel.delete("La sala temporal quedó vacía").catch(() => {});
      temporaryRooms.delete(oldState.channelId);
    }
  }

  if (oldState.channelId && oldState.channelId !== newState.channelId) {
    const action = newState.channelId ? "cambió de canal de voz" : "salió de un canal de voz";
    await sendLog(member.guild, new EmbedBuilder().setColor(0xB9D9E8).setTitle("Actividad de voz")
      .setDescription(`${member.user.tag} ${action}.`).setTimestamp());
  }
});

// Anti-spam básico: excluye canales cuyo nombre incluya "spam" y solo avisa.
const recentMessages = new Map();
client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot || message.channel.name?.toLowerCase().includes("spam")) return;
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const timestamps = (recentMessages.get(key) || []).filter(t => now - t < 7000);
  timestamps.push(now);
  recentMessages.set(key, timestamps);
  if (timestamps.length >= 6) {
    await message.reply("⚠️ Parece que estás enviando mensajes demasiado rápido. Tómate un momento.").catch(() => {});
    recentMessages.delete(key);
  }
});

client.login(DISCORD_TOKEN).catch(error => {
  console.error("No se pudo iniciar sesión. Revisa DISCORD_TOKEN.", error.message);
  process.exit(1);
});
