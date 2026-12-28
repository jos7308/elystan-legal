require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const {
  Client, GatewayIntentBits, Partials, Events,
  SlashCommandBuilder, REST, Routes, PermissionFlagsBits,
  ChannelType, EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, StringSelectMenuBuilder, ModalBuilder,
  TextInputBuilder, TextInputStyle
} = require("discord.js");

const extra = require("./extra-features");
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
    GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration, GatewayIntentBits.GuildVoiceStates
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember]
});
extra.attach(client);

const commands = [
  new SlashCommandBuilder().setName("ping").setDescription("Comprueba si ELYSTAN está funcionando."),
  new SlashCommandBuilder().setName("ayuda").setDescription("Muestra los comandos disponibles."),
  new SlashCommandBuilder().setName("panel-sala").setDescription("Abre los controles de tu sala temporal."),
  new SlashCommandBuilder().setName("bienvenida").setDescription("Configura las bienvenidas de ELYSIAN.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName("canal").setDescription("Elige el canal de bienvenida.")
      .addChannelOption(o => o.setName("canal").setDescription("Canal de texto.").addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName("mensaje").setDescription("Personaliza el mensaje.")
      .addStringOption(o => o.setName("texto").setDescription("Variables: {user}, {username}, {server}, {membercount}.").setMaxLength(1800).setRequired(true)))
    .addSubcommand(s => s.setName("color").setDescription("Cambia el color del embed.")
      .addStringOption(o => o.setName("hex").setDescription("Ejemplo: #B9E8D2").setRequired(true)))
    .addSubcommand(s => s.setName("imagen").setDescription("Añade o quita la imagen.")
      .addStringOption(o => o.setName("url").setDescription("URL de imagen o escribe ninguna.").setRequired(true)))
    .addSubcommand(s => s.setName("probar").setDescription("Envía una vista previa."))
    .addSubcommand(s => s.setName("activar").setDescription("Activa las bienvenidas."))
    .addSubcommand(s => s.setName("desactivar").setDescription("Desactiva las bienvenidas.")),

  new SlashCommandBuilder().setName("despedida").setDescription("Configura los mensajes de despedida.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(x => x.setName("canal").setDescription("Elige el canal de despedidas.")
      .addChannelOption(o => o.setName("canal").setDescription("Canal de texto.").addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(x => x.setName("mensaje").setDescription("Personaliza la despedida.")
      .addStringOption(o => o.setName("texto").setDescription("Variables: {username}, {server}, {membercount}.").setMaxLength(1800).setRequired(true)))
    .addSubcommand(x => x.setName("activar").setDescription("Activa las despedidas."))
    .addSubcommand(x => x.setName("desactivar").setDescription("Desactiva las despedidas.")),
  new SlashCommandBuilder().setName("registros").setDescription("Configura el canal de registros.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(o => o.setName("canal").setDescription("Canal donde se enviarán los registros.").addChannelTypes(ChannelType.GuildText).setRequired(true)),
  new SlashCommandBuilder().setName("advertir").setDescription("Envía una advertencia a un miembro.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("miembro").setDescription("Miembro que recibirá la advertencia.").setRequired(true))
    .addStringOption(o => o.setName("motivo").setDescription("Motivo de la advertencia.").setMaxLength(500)),
  new SlashCommandBuilder().setName("expulsar").setDescription("Expulsa a un miembro del servidor.")
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName("miembro").setDescription("Miembro que será expulsado.").setRequired(true))
    .addStringOption(o => o.setName("motivo").setDescription("Motivo.").setMaxLength(500)),
  new SlashCommandBuilder().setName("banear").setDescription("Banea a un miembro del servidor.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName("miembro").setDescription("Miembro que será baneado.").setRequired(true))
    .addStringOption(o => o.setName("motivo").setDescription("Motivo.").setMaxLength(500)),
  new SlashCommandBuilder().setName("silenciar").setDescription("Aplica un tiempo de espera a un miembro.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName("miembro").setDescription("Miembro que será silenciado temporalmente.").setRequired(true))
    .addIntegerOption(o => o.setName("minutos").setDescription("Duración entre 1 y 40320 minutos.").setMinValue(1).setMaxValue(40320).setRequired(true))
    .addStringOption(o => o.setName("motivo").setDescription("Motivo.").setMaxLength(500)),
  new SlashCommandBuilder().setName("configurar-logs").setDescription("Muestra cómo configurar los registros.").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("limpiar").setDescription("Elimina mensajes recientes de este canal.")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Cantidad de mensajes (1 a 50).").setMinValue(1).setMaxValue(50).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
].map(c => c.toJSON()).concat(extra.commands);

async function sendToChannel(guild, channelId, payload) {
  if (!channelId) return;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (channel && channel.isTextBased()) await channel.send(payload).catch(() => {});
}
async function sendLog(guild, embed) {
  const channelId = welcomeSettings[guild.id]?.logChannelId || LOG_CHANNEL_ID;
  await sendToChannel(guild, channelId, { embeds: [embed] });
}
const WELCOME_SETTINGS_FILE = path.join(__dirname, "welcome-settings.json");
let welcomeSettings = {};
try {
  if (fs.existsSync(WELCOME_SETTINGS_FILE)) welcomeSettings = JSON.parse(fs.readFileSync(WELCOME_SETTINGS_FILE, "utf8"));
} catch (error) { console.error("No se pudo leer la configuración de bienvenida:", error.message); }
function saveWelcomeSettings() {
  fs.writeFileSync(WELCOME_SETTINGS_FILE, JSON.stringify(welcomeSettings, null, 2));
}
function getWelcomeConfig(guildId) {
  return welcomeSettings[guildId] || {
    channelId: WELCOME_CHANNEL_ID || null,
    goodbyeChannelId: GOODBYE_CHANNEL_ID || null,
    goodbyeMessage: "¡Hasta pronto, {username}! Esperamos verte de nuevo en {server}.",
    goodbyeEnabled: true,
    message: "¡Hola {user}! 💚 Bienvenido/a a {server}. Ya somos {membercount} miembros. ¡Disfruta la comunidad!",
    color: "#B9E8D2", image: "", enabled: true
  };
}
function welcomeEmbed(member) {
  const config = getWelcomeConfig(member.guild.id);
  const message = config.message.replaceAll("{user}", "<@" + member.id + ">")
    .replaceAll("{username}", member.user.username)
    .replaceAll("{server}", member.guild.name)
    .replaceAll("{membercount}", String(member.guild.memberCount));
  const color = /^#[0-9A-Fa-f]{6}$/.test(config.color || "") ? config.color : "#B9E8D2";
  const embed = new EmbedBuilder().setColor(color).setTitle("💚 ¡Tenemos un nuevo miembro!")
    .setDescription(message).setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .setFooter({ text: "ELYSIAN • Comunidad" }).setTimestamp();
  if (config.image) embed.setImage(config.image);
  return embed;
}
const temporaryRooms = new Set();
const roomOwners = new Map();

function isRoomOwner(member, channelId) {
  return roomOwners.get(channelId) === member.id;
}
function panelPayload(channelId) {
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`room:lock:${channelId}`).setLabel("Cerrar / abrir").setEmoji("🔒").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`room:transfer:${channelId}`).setLabel("Pasar corona").setEmoji("👑").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`room:kick:${channelId}`).setLabel("Expulsar").setEmoji("🚪").setStyle(ButtonStyle.Danger)
  );
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`room:rename:${channelId}`).setLabel("Cambiar nombre").setEmoji("✏️").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`room:limit:${channelId}`).setLabel("Límite").setEmoji("👥").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`room:delete:${channelId}`).setLabel("Eliminar sala").setEmoji("🗑️").setStyle(ButtonStyle.Danger)
  );
  return {
    content: "💚 **Panel de control de tu sala**\nSolo la persona que tiene la corona puede usar estos controles.",
    components: [row1, row2]
  };
}
async function getOwnedRoom(interaction, channelId) {
  const room = await interaction.guild.channels.fetch(channelId).catch(() => null);
  if (!room || room.type !== ChannelType.GuildVoice || !temporaryRooms.has(channelId)) {
    await interaction.reply({ content: "Esta sala ya no existe o no es una sala temporal.", ephemeral: true });
    return null;
  }
  if (!isRoomOwner(interaction.member, channelId)) {
    await interaction.reply({ content: "👑 Solo quien tiene la corona de esta sala puede usar el panel.", ephemeral: true });
    return null;
  }
  return room;
}

client.once(Events.ClientReady, async c => {
  console.log(`ELYSTAN conectado como ${c.user.tag}`);
  if (GUILD_ID) {
    const guild = await c.guilds.fetch(GUILD_ID).catch(() => null);
    if (guild) {
      const category = await guild.channels.fetch(TEMP_VOICE_CATEGORY_ID).catch(() => null);
      if (category) {
        const channels = await guild.channels.fetch();
        for (const channel of channels.values()) {
          if (channel.parentId === TEMP_VOICE_CATEGORY_ID && channel.type === ChannelType.GuildVoice && channel.name.startsWith("🔊")) {
            temporaryRooms.add(channel.id);
            const ownerOverwrite = channel.permissionOverwrites.cache.find(o =>
              o.id !== guild.roles.everyone.id && o.id !== c.user.id &&
              o.allow.has(PermissionFlagsBits.ManageChannels)
            );
            if (ownerOverwrite) roomOwners.set(channel.id, ownerOverwrite.id);
          }
        }
      }
    }
    const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log("Comandos registrados en el servidor indicado.");
  } else {
    console.log("Define GUILD_ID para registrar los comandos del servidor.");
  }
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    // Los comandos administrativos con permisos elevados quedan reservados al Founder.
    if (interaction.isChatInputCommand() && interaction.commandName !== "panel-sala") {
      const founderId = process.env.OWNER_ID || "963251589349535805";
      const founderOnlyCommands = new Set(commands
        .filter(command => command.default_member_permissions != null)
        .map(command => command.name));
      if (founderOnlyCommands.has(interaction.commandName) && interaction.user.id !== founderId) {
        return interaction.reply({
          content: "🔒 Este comando administrativo está reservado al Founder de ELYSIAN.",
          ephemeral: true
        });
      }
    }
    if (await extra.handleInteraction(interaction)) return;
    if (interaction.isChatInputCommand()) {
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
              { name: "/panel-sala", value: "Abre los controles de tu sala temporal." },
              { name: "/configurar-logs", value: "Muestra cómo configurar registros." },
              { name: "/limpiar cantidad", value: "Elimina entre 1 y 50 mensajes." },
              { name: "/bienvenida", value: "Personaliza el embed de bienvenida." },
              { name: "/despedida", value: "Configura los mensajes de salida." },
              { name: "/registros", value: "Selecciona el canal de registros." },
              { name: "/advertir, /expulsar, /banear, /silenciar, /unban", value: "Herramientas de moderación e historial de sanciones." },
              { name: "/historial miembro", value: "Consulta las sanciones registradas de un miembro." },
              { name: "/founder-rol", value: "Configura el rol exclusivo de Founder." },
              { name: "/cerrarcanal, /abrircanal", value: "Cierra canales y restaura sus permisos." },
              { name: "/permitirrol, /quitarrol", value: "Administra qué roles pueden escribir en un canal cerrado." },
              { name: "/stats", value: "Muestra las estadísticas del servidor." },
              { name: "/panel-founder", value: "Abre el panel administrativo exclusivo de Founder." },
              { name: "/top", value: "Muestra el ranking de experiencia del servidor." },
              { name: "/respaldo", value: "Descarga una copia de seguridad de los datos del bot." },
              { name: "/rol-temporal", value: "Asigna un rol durante un tiempo y lo retira al expirar." },
              { name: "/sugerir", value: "Envía una idea para la comunidad." },
              { name: "/sugerencias-config", value: "Configura el canal de sugerencias." },
              { name: "/reportar", value: "Envía un reporte privado al equipo." },
              { name: "/reportes-config", value: "Configura el canal privado de reportes." },
              { name: "/encuesta", value: "Publica una encuesta con reacciones." },
              { name: "/evento-anuncio", value: "Publica un anuncio de evento." },
              { name: "/roles-panel", value: "Publica un menú de roles autoasignables." }
            ).setFooter({ text: "ELYSIAN • Comunidad" })],
          ephemeral: true
        });
      }
      if (interaction.commandName === "panel-sala") {
        const voiceChannel = interaction.member.voice?.channel;
        if (!voiceChannel || !temporaryRooms.has(voiceChannel.id)) {
          return interaction.reply({ content: "Primero entra a tu sala temporal para abrir su panel.", ephemeral: true });
        }
        if (!isRoomOwner(interaction.member, voiceChannel.id)) {
          return interaction.reply({ content: "👑 Solo quien tiene la corona puede abrir el panel de esta sala.", ephemeral: true });
        }
        return interaction.reply({ ...panelPayload(voiceChannel.id), ephemeral: true });
      }
      if (interaction.commandName === "bienvenida") {
        const sub = interaction.options.getSubcommand();
        const config = getWelcomeConfig(interaction.guildId);
        if (sub === "canal") {
          config.channelId = interaction.options.getChannel("canal", true).id;
          welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
          return interaction.reply({ content: "💚 Canal configurado: <#" + config.channelId + ">.", ephemeral: true });
        }
        if (sub === "mensaje") {
          config.message = interaction.options.getString("texto", true);
          welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
          return interaction.reply({ content: "💚 Mensaje guardado. Variables: {user}, {username}, {server}, {membercount}.", ephemeral: true });
        }
        if (sub === "color") {
          const color = interaction.options.getString("hex", true).trim();
          if (!/^#[0-9A-Fa-f]{6}$/.test(color)) return interaction.reply({ content: "Usa un hexadecimal válido, por ejemplo #B9E8D2.", ephemeral: true });
          config.color = color; welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
          return interaction.reply({ content: "🎨 Color actualizado a " + color + ".", ephemeral: true });
        }
        if (sub === "imagen") {
          const url = interaction.options.getString("url", true).trim();
          if (url.toLowerCase() === "ninguna") config.image = "";
          else {
            let parsed;
            try { parsed = new URL(url); } catch (error) {}
            if (!parsed || !["http:", "https:"].includes(parsed.protocol)) return interaction.reply({ content: "Envía una URL http(s) válida o escribe ninguna.", ephemeral: true });
            config.image = url;
          }
          welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
          return interaction.reply({ content: config.image ? "🖼️ Imagen guardada." : "🖼️ Imagen eliminada.", ephemeral: true });
        }
        if (sub === "activar" || sub === "desactivar") {
          config.enabled = sub === "activar"; welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
          return interaction.reply({ content: config.enabled ? "💚 Bienvenidas activadas." : "Bienvenidas desactivadas.", ephemeral: true });
        }
        if (sub === "probar") {
          if (!config.channelId) return interaction.reply({ content: "Primero configura un canal con /bienvenida canal.", ephemeral: true });
          const target = await interaction.guild.channels.fetch(config.channelId).catch(() => null);
          if (!target || !target.isTextBased()) return interaction.reply({ content: "No encuentro el canal configurado. Configúralo de nuevo.", ephemeral: true });
          await target.send({ content: "Vista previa de bienvenida para <@" + interaction.user.id + ">:", embeds: [welcomeEmbed(interaction.member)] });
          return interaction.reply({ content: "💚 Vista previa enviada a <#" + config.channelId + ">.", ephemeral: true });
        }
      }
      if (interaction.commandName === "despedida") {
        const sub = interaction.options.getSubcommand();
        const config = getWelcomeConfig(interaction.guildId);
        if (sub === "canal") {
          config.goodbyeChannelId = interaction.options.getChannel("canal", true).id;
          welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
          return interaction.reply({ content: "💙 Canal de despedidas configurado: <#" + config.goodbyeChannelId + ">.", ephemeral: true });
        }
        if (sub === "mensaje") {
          config.goodbyeMessage = interaction.options.getString("texto", true);
          welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
          return interaction.reply({ content: "💙 Mensaje de despedida guardado. Variables: {username}, {server}, {membercount}.", ephemeral: true });
        }
        if (sub === "activar" || sub === "desactivar") {
          config.goodbyeEnabled = sub === "activar";
          welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
          return interaction.reply({ content: config.goodbyeEnabled ? "💙 Despedidas activadas." : "Despedidas desactivadas.", ephemeral: true });
        }
      }
      if (interaction.commandName === "registros") {
        const channel = interaction.options.getChannel("canal", true);
        const config = getWelcomeConfig(interaction.guildId);
        config.logChannelId = channel.id;
        welcomeSettings[interaction.guildId] = config; saveWelcomeSettings();
        return interaction.reply({ content: "📋 Canal de registros configurado: " + channel + ".", ephemeral: true });
      }
      if (interaction.commandName === "configurar-logs") {
        return interaction.reply({ content: "Usa /registros canal para elegir dónde recibirá ELYSIAN los registros.", ephemeral: true });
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
    }

    if (interaction.isButton() && interaction.customId.startsWith("room:")) {
      const [, action, channelId] = interaction.customId.split(":");
      const room = await getOwnedRoom(interaction, channelId);
      if (!room) return;

      if (action === "lock") {
        const everyone = interaction.guild.roles.everyone;
        const overwrite = room.permissionOverwrites.cache.get(everyone.id);
        const currentlyLocked = overwrite?.deny.has(PermissionFlagsBits.Connect) || false;
        await room.permissionOverwrites.edit(everyone.id, {
          ViewChannel: true,
          Connect: currentlyLocked ? true : false
        });
        return interaction.reply({ content: currentlyLocked ? "🔓 Tu sala está abierta: pueden entrar." : "🔒 Tu sala está cerrada: no pueden entrar más personas.", ephemeral: true });
      }

      if (action === "transfer" || action === "kick") {
        const candidates = [...room.members.values()].filter(m =>
          m.id !== interaction.user.id && !m.user.bot
        );
        if (!candidates.length) {
          return interaction.reply({ content: action === "transfer" ? "No hay otra persona en la sala para recibir la corona." : "No hay otras personas en tu sala para expulsar.", ephemeral: true });
        }
        const menu = new StringSelectMenuBuilder()
          .setCustomId(`roomselect:${action}:${channelId}`)
          .setPlaceholder(action === "transfer" ? "Elige quién recibirá la corona" : "Elige a quién expulsar")
          .addOptions(candidates.slice(0, 25).map(m => ({ label: m.user.username.slice(0, 100), value: m.id })));
        return interaction.reply({ content: action === "transfer" ? "👑 Selecciona a la nueva persona propietaria:" : "Selecciona a la persona que quieres sacar:", components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }

      if (action === "rename" || action === "limit") {
        const modal = new ModalBuilder()
          .setCustomId(`roommodal:${action}:${channelId}`)
          .setTitle(action === "rename" ? "Cambiar nombre de la sala" : "Límite de usuarios");
        const input = new TextInputBuilder()
          .setCustomId("value")
          .setLabel(action === "rename" ? "Nuevo nombre" : "Número de personas (0 = sin límite)")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(action === "rename" ? 90 : 2)
          .setPlaceholder(action === "rename" ? "Mi sala" : "5");
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return interaction.showModal(modal);
      }

      if (action === "delete") {
        await interaction.reply({ content: "🗑️ Eliminando tu sala temporal…", ephemeral: true });
        temporaryRooms.delete(channelId);
        roomOwners.delete(channelId);
        await room.delete("Sala temporal eliminada por su propietario").catch(() => {});
        return;
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith("roomselect:")) {
      const [, action, channelId] = interaction.customId.split(":");
      const room = await getOwnedRoom(interaction, channelId);
      if (!room) return;
      const targetId = interaction.values[0];
      const target = await interaction.guild.members.fetch(targetId).catch(() => null);
      if (!target || target.voice.channelId !== channelId) {
        return interaction.reply({ content: "Esa persona ya no está en la sala.", ephemeral: true });
      }
      if (action === "transfer") {
        await room.permissionOverwrites.edit(interaction.user.id, {
          ViewChannel: true, Connect: true, ManageChannels: false, MoveMembers: false
        });
        await room.permissionOverwrites.edit(target.id, {
          ViewChannel: true, Connect: true, ManageChannels: true, MoveMembers: true
        });
        roomOwners.set(channelId, target.id);
        return interaction.update({ content: `👑 ¡La corona ahora pertenece a <@${target.id}>!`, components: [] });
      }
      if (action === "kick") {
        await target.voice.setChannel(null, "Expulsado de una sala temporal por su propietario");
        return interaction.update({ content: `🚪 <@${target.id}> salió de tu sala.`, components: [] });
      }
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith("roommodal:")) {
      const [, action, channelId] = interaction.customId.split(":");
      const room = await getOwnedRoom(interaction, channelId);
      if (!room) return;
      const value = interaction.fields.getTextInputValue("value").trim();
      if (action === "rename") {
        if (!value) return interaction.reply({ content: "Escribe un nombre válido.", ephemeral: true });
        await room.setName(`🔊 ${value}`);
        return interaction.reply({ content: "✏️ Nombre de la sala actualizado.", ephemeral: true });
      }
      if (action === "limit") {
        const limit = Number(value);
        if (!Number.isInteger(limit) || limit < 0 || limit > 99) {
          return interaction.reply({ content: "Escribe un número entre 0 y 99. Usa 0 para quitar el límite.", ephemeral: true });
        }
        await room.setUserLimit(limit);
        return interaction.reply({ content: limit === 0 ? "👥 Se quitó el límite de usuarios." : `👥 Límite establecido en ${limit} personas.`, ephemeral: true });
      }
    }
  } catch (error) {
    console.error("Error en interacción:", error);
    const message = "No pude completar esa acción. Revisa los permisos del bot e inténtalo de nuevo.";
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({ content: message, ephemeral: true }).catch(() => {});
    } else {
      await interaction.reply({ content: message, ephemeral: true }).catch(() => {});
    }
  }
});

client.on(Events.GuildMemberAdd, async member => {
  const config = getWelcomeConfig(member.guild.id);
  if (config.enabled && config.channelId) {
    await sendToChannel(member.guild, config.channelId, {
      embeds: [welcomeEmbed(member)]
    });
  }
  await sendLog(member.guild, new EmbedBuilder().setColor(0xB9E8D2).setTitle("Miembro nuevo")
    .setDescription(member.user.tag + " se unió al servidor.").setTimestamp());
});

client.on(Events.GuildMemberRemove, async member => {
  const config = getWelcomeConfig(member.guild.id);
  if (config.goodbyeEnabled !== false && (config.goodbyeChannelId || GOODBYE_CHANNEL_ID)) {
    const goodbyeText = (config.goodbyeMessage || "¡Hasta pronto, {username}! Esperamos verte de nuevo en {server}.")
      .replaceAll("{username}", member.user?.username || "Un miembro")
      .replaceAll("{server}", member.guild.name)
      .replaceAll("{membercount}", String(member.guild.memberCount));
    const goodbye = new EmbedBuilder().setColor(0x8DB8E8).setTitle("Hasta pronto 💙")
      .setDescription(goodbyeText).setFooter({ text: "ELYSIAN • Comunidad" }).setTimestamp();
    await sendToChannel(member.guild, config.goodbyeChannelId || GOODBYE_CHANNEL_ID, { embeds: [goodbye] });
  }
  await sendLog(member.guild, new EmbedBuilder().setColor(0x8DB8E8).setTitle("Miembro salió")
    .setDescription(`${member.user?.tag || member.id} salió del servidor.`).setTimestamp());
});

client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
  if (!newMessage.guild || newMessage.author?.bot) return;
  if (oldMessage.partial) await oldMessage.fetch().catch(() => null);
  if (oldMessage.content === newMessage.content) return;
  const before = (oldMessage.content || "Contenido no disponible").slice(0, 900);
  const after = (newMessage.content || "Contenido no disponible").slice(0, 900);
  await sendLog(newMessage.guild, new EmbedBuilder().setColor(0xE8C58D).setTitle("Mensaje editado")
    .setDescription("Canal: <#" + newMessage.channelId + ">\nAutor: " + (newMessage.author?.tag || "No disponible"))
    .addFields({ name: "Antes", value: before }, { name: "Después", value: after }).setTimestamp());
});

client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
  const before = new Set(oldMember.roles.cache.keys());
  const after = new Set(newMember.roles.cache.keys());
  const added = [...after].filter(id => !before.has(id) && id !== newMember.guild.id);
  const removed = [...before].filter(id => !after.has(id) && id !== newMember.guild.id);
  if (!added.length && !removed.length) return;
  const fields = [];
  if (added.length) fields.push({ name: "Roles añadidos", value: added.map(id => "<@&" + id + ">").join(", ").slice(0, 1000) });
  if (removed.length) fields.push({ name: "Roles retirados", value: removed.map(id => "<@&" + id + ">").join(", ").slice(0, 1000) });
  await sendLog(newMember.guild, new EmbedBuilder().setColor(0xB9D9E8).setTitle("Roles actualizados")
    .setDescription(newMember.user.tag).addFields(fields).setTimestamp());
});

client.on(Events.GuildBanAdd, ban => {
  sendLog(ban.guild, new EmbedBuilder().setColor(0xE89AAB).setTitle("Miembro baneado")
    .setDescription(`${ban.user.tag} fue baneado.`).setTimestamp());
});

client.on(Events.MessageDelete, message => {
  if (!message.guild || message.author?.bot) return;
  sendLog(message.guild, new EmbedBuilder().setColor(0xE8C58D).setTitle("Mensaje eliminado")
    .setDescription(`Canal: <#${message.channelId}>\nAutor: ${message.author?.tag || "No disponible"}`).setTimestamp());
});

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
          { id: guild.roles.everyone.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
          { id: member.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers] },
          { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers] }
        ],
        reason: `Sala temporal creada para ${member.user.tag}`
      });
      temporaryRooms.add(room.id);
      roomOwners.set(room.id, member.id);
      // Publica el panel en el chat integrado del propio canal de voz.
      if (typeof room.send === "function") {
        await room.send(panelPayload(room.id)).catch(error => {
          console.error("No se pudo publicar el panel en el chat de voz:", error.message);
        });
      } else {
        console.error("Este canal de voz no admite enviar mensajes desde esta versión de discord.js.");
      }
      await member.voice.setChannel(room).catch(async () => {
        await room.delete("No se pudo mover al usuario a su sala temporal").catch(() => {});
        temporaryRooms.delete(room.id);
        roomOwners.delete(room.id);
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
      roomOwners.delete(oldState.channelId);
    } else if (oldChannel && roomOwners.get(oldState.channelId) === member.id && oldChannel.members.size > 0) {
      const nextOwner = oldChannel.members.first();
      if (nextOwner) {
        roomOwners.set(oldState.channelId, nextOwner.id);
        await oldChannel.permissionOverwrites.edit(nextOwner.id, {
          ViewChannel: true, Connect: true, ManageChannels: true, MoveMembers: true
        }).catch(() => {});
      }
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
