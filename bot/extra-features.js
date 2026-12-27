const fs = require("node:fs");
const path = require("node:path");
const {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder, AttachmentBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");

const adminFeatures = require("./admin-features");
const communityFeatures = require("./community-features");
const allInOneFeatures = require("./all-in-one-features");
const musicFeatures = require("./music-features");

const SETTINGS_PATH = path.join(__dirname, "extra-settings.json");
const LEVELS_PATH = path.join(__dirname, "levels.json");
let settings = {};
let levels = {};
try { if (fs.existsSync(SETTINGS_PATH)) settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf8")); } catch {}
try { if (fs.existsSync(LEVELS_PATH)) levels = JSON.parse(fs.readFileSync(LEVELS_PATH, "utf8")); } catch {}
const saveSettings = () => fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2));
const saveLevels = () => fs.writeFileSync(LEVELS_PATH, JSON.stringify(levels, null, 2));
const cfg = id => settings[id] ||= { autoRoleId: null, raidEnabled: true, raidThreshold: 7, raidWindow: 10, inviteFilter: false, ticketCategoryId: null, ticketSupportRoleId: null, ticketPanelChannelId: null };
const admin = i => i.memberPermissions?.has(PermissionFlagsBits.Administrator);
const commands = [
  new SlashCommandBuilder().setName("autorol").setDescription("Configura el rol automático de nuevos miembros.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addRoleOption(o => o.setName("rol").setDescription("Rol que recibirán al entrar.").setRequired(true)),
  new SlashCommandBuilder().setName("anti-raid").setDescription("Activa o desactiva alertas de entradas masivas.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addBooleanOption(o => o.setName("activar").setDescription("Activar protección.").setRequired(true))
    .addIntegerOption(o => o.setName("umbral").setDescription("Cantidad de entradas para alertar (3-20).").setMinValue(3).setMaxValue(20)),
  new SlashCommandBuilder().setName("filtro-invites").setDescription("Configura el filtro de invitaciones de Discord.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addBooleanOption(o => o.setName("activar").setDescription("Activar filtro.").setRequired(true)),
  new SlashCommandBuilder().setName("tickets").setDescription("Configura el sistema de tickets.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName("categoria").setDescription("Selecciona la categoría donde se crearán tickets.")
      .addChannelOption(o => o.setName("categoria").setDescription("Categoría de tickets.").addChannelTypes(ChannelType.GuildCategory).setRequired(true)))
    .addSubcommand(s => s.setName("rol").setDescription("Selecciona el rol del equipo de soporte.")
      .addRoleOption(o => o.setName("rol").setDescription("Rol que podrá ver los tickets.").setRequired(true)))
    .addSubcommand(s => s.setName("publicar").setDescription("Publica el panel de tickets.")
      .addChannelOption(o => o.setName("canal").setDescription("Canal donde irá el panel.").addChannelTypes(ChannelType.GuildText).setRequired(true))),
  new SlashCommandBuilder().setName("configuracion").setDescription("Muestra el estado de configuración de ELYSTAN.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("nivel").setDescription("Consulta tu nivel y experiencia.")
    .addUserOption(o => o.setName("miembro").setDescription("Miembro que quieres consultar.")),
  new SlashCommandBuilder().setName("top").setDescription("Muestra el ranking de experiencia del servidor."),
  new SlashCommandBuilder().setName("respaldo").setDescription("Descarga una copia de seguridad de la configuración y los niveles.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
].map(c => c.toJSON()).concat(adminFeatures.commands, communityFeatures.commands, allInOneFeatures.commands, musicFeatures.commands);

const recentJoins = new Map();
const xpCooldown = new Map();
const mentionAlerts = new Map();

async function handleInteraction(i) {
  if (await adminFeatures.handleInteraction(i)) return true;
  if (await communityFeatures.handleInteraction(i)) return true;
  if (await allInOneFeatures.handleInteraction(i)) return true;
  if (await musicFeatures.handleInteraction(i)) return true;
  if (i.isChatInputCommand()) {
    const c = cfg(i.guildId);
    if (i.commandName === "respaldo") {
      const names = ["welcome-settings.json", "admin-settings.json", "extra-settings.json", "levels.json", "community-settings.json"];
      const files = {};
      for (const name of names) {
        const filePath = path.join(__dirname, name);
        if (!fs.existsSync(filePath)) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
          files[name] = name === "levels.json"
            ? Object.fromEntries(Object.entries(parsed).filter(([key]) => key.startsWith(i.guildId + ":")))
            : (parsed[i.guildId] || {});
        } catch { files[name] = { error: "No se pudo leer este archivo." }; }
      }
      const payload = Buffer.from(JSON.stringify({ createdAt: new Date().toISOString(), guildId: i.guildId, files }, null, 2));
      if (payload.length > 8 * 1024 * 1024) return i.reply({ content: "La copia supera el límite de tamaño para enviarla aquí. Usa almacenamiento persistente en el alojamiento.", ephemeral: true }).then(() => true);
      const attachment = new AttachmentBuilder(payload, { name: "elysian-backup-" + Date.now() + ".json" });
      return i.reply({ content: "🗂️ Copia de seguridad de configuración, sanciones y niveles. Guárdala en un lugar privado.", files: [attachment], ephemeral: true }).then(() => true);
    }
    if (i.commandName === "autorol") {
      const role = i.options.getRole("rol", true);
      c.autoRoleId = role.id; saveSettings();
      return i.reply({ content: "💚 Rol automático configurado: " + role + ".", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "anti-raid") {
      c.raidEnabled = i.options.getBoolean("activar", true);
      c.raidThreshold = i.options.getInteger("umbral") || c.raidThreshold || 7;
      saveSettings();
      return i.reply({ content: c.raidEnabled ? "🛡️ Alertas anti-raid activadas. Avisaré si entran " + c.raidThreshold + " miembros en 10 segundos; no expulsaré a nadie automáticamente." : "Alertas anti-raid desactivadas.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "filtro-invites") {
      c.inviteFilter = i.options.getBoolean("activar", true); saveSettings();
      return i.reply({ content: c.inviteFilter ? "🔗 Filtro de invitaciones activado." : "Filtro de invitaciones desactivado.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "tickets") {
      const sub = i.options.getSubcommand();
      if (sub === "categoria") c.ticketCategoryId = i.options.getChannel("categoria", true).id;
      if (sub === "rol") c.ticketSupportRoleId = i.options.getRole("rol", true).id;
      if (sub === "publicar") {
        c.ticketPanelChannelId = i.options.getChannel("canal", true).id;
        if (!c.ticketCategoryId) return i.reply({ content: "Primero configura /tickets categoria.", ephemeral: true }).then(() => true);
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("elysian:ticket-open").setLabel("Abrir ticket").setEmoji("🎫").setStyle(ButtonStyle.Success));
        const channel = await i.guild.channels.fetch(c.ticketPanelChannelId);
        await channel.send({ embeds: [new EmbedBuilder().setColor(0xB9E8D2).setTitle("💚 Centro de soporte").setDescription("Pulsa el botón para crear un canal privado y recibir ayuda del equipo de ELYSIAN.")], components: [row] });
        saveSettings();
        return i.reply({ content: "🎫 Panel de tickets publicado en " + channel + ".", ephemeral: true }).then(() => true);
      }
      saveSettings();
      return i.reply({ content: sub === "categoria" ? "Categoría de tickets guardada." : "Rol de soporte guardado.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "configuracion") {
      const role = c.autoRoleId ? "<@&" + c.autoRoleId + ">" : "Sin configurar";
      const cat = c.ticketCategoryId ? "<#" + c.ticketCategoryId + ">" : "Sin configurar";
      return i.reply({ embeds: [new EmbedBuilder().setColor(0xB9E8D2).setTitle("⚙️ Configuración de ELYSTAN")
        .addFields(
          { name: "Autorol", value: role, inline: true },
          { name: "Anti-raid", value: c.raidEnabled ? "Alertas activadas" : "Desactivado", inline: true },
          { name: "Filtro de invitaciones", value: c.inviteFilter ? "Activado" : "Desactivado", inline: true },
          { name: "Tickets", value: cat, inline: true },
          { name: "Canal de tickets", value: c.ticketPanelChannelId ? "<#" + c.ticketPanelChannelId + ">" : "Sin configurar", inline: true }
        )], ephemeral: true }).then(() => true);
    }
    if (i.commandName === "top") {
      const prefix = i.guildId + ":";
      const ranking = Object.entries(levels)
        .filter(([key]) => key.startsWith(prefix))
        .sort((a, b) => (b[1].xp || 0) - (a[1].xp || 0))
        .slice(0, 10);
      if (!ranking.length) return i.reply({ content: "Todavía no hay experiencia registrada. ¡Participa en la comunidad para comenzar!", ephemeral: true }).then(() => true);
      const lines = await Promise.all(ranking.map(async ([key, value], index) => {
        const userId = key.slice(prefix.length);
        const member = await i.guild.members.fetch(userId).catch(() => null);
        return "**" + (index + 1) + ".** " + (member ? member.user.username : "<@" + userId + ">") +
          " — Nivel **" + (value.level || 0) + "** · " + (value.xp || 0) + " XP";
      }));
      return i.reply({ embeds: [new EmbedBuilder().setColor(0xB9E8D2).setTitle("🏆 Ranking de ELYSIAN").setDescription(lines.join("\n")).setFooter({ text: "Top 10 • ELYSIAN" })], ephemeral: true }).then(() => true);
    }
    if (i.commandName === "nivel") {
      const user = i.options.getUser("miembro") || i.user;
      const data = levels[i.guildId + ":" + user.id] || { xp: 0, level: 0 };
      const next = (data.level + 1) * (data.level + 1) * 100;
      return i.reply({ embeds: [new EmbedBuilder().setColor(0xB9E8D2).setTitle("✨ Nivel de " + user.username)
        .setDescription("Nivel **" + data.level + "**\nExperiencia: **" + data.xp + "** / **" + next + "**")], ephemeral: true }).then(() => true);
    }
  }
  if (i.isButton() && i.customId === "elysian:ticket-open") {
    const c = cfg(i.guildId);
    if (!c.ticketCategoryId) return i.reply({ content: "El sistema de tickets todavía no está configurado.", ephemeral: true });
    const existing = i.guild.channels.cache.find(ch => ch.parentId === c.ticketCategoryId && ch.topic?.startsWith("ticket-owner:" + i.user.id) && !ch.topic.includes("ticket-closed:true"));
    if (existing) return i.reply({ content: "Ya tienes un ticket abierto: " + existing + ".", ephemeral: true });
    const overwrites = [
      { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
      { id: i.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] }
    ];
    if (c.ticketSupportRoleId) overwrites.push({ id: c.ticketSupportRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
    const safeName = "ticket-" + i.user.username.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 15);
    const channel = await i.guild.channels.create({ name: safeName, type: ChannelType.GuildText, parent: c.ticketCategoryId, topic: "ticket-owner:" + i.user.id, permissionOverwrites: overwrites, reason: "Ticket abierto por " + i.user.tag });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("elysian:ticket-claim").setLabel("Reclamar ticket").setEmoji("🙋").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("elysian:ticket-close").setLabel("Cerrar ticket").setEmoji("🔒").setStyle(ButtonStyle.Danger)
    );
    await channel.send({ content: i.user + (c.ticketSupportRoleId ? " <@&" + c.ticketSupportRoleId + ">" : "") + " Gracias por contactar al equipo. Describe aquí cómo podemos ayudarte.", components: [row] });
    return i.reply({ content: "🎫 Tu ticket está listo: " + channel + ".", ephemeral: true });
  }
  if (i.isButton() && i.customId === "elysian:ticket-claim") {
    const c = cfg(i.guildId);
    const topic = i.channel.topic || "";
    const ownerId = topic.split(";")[0].replace("ticket-owner:", "");
    const isSupport = c.ticketSupportRoleId && i.member.roles.cache.has(c.ticketSupportRoleId);
    if (!isSupport && !admin(i)) return i.reply({ content: "Solo el equipo de soporte puede reclamar tickets.", ephemeral: true });
    if (topic.includes(";ticket-closed:true")) return i.reply({ content: "Este ticket ya está cerrado.", ephemeral: true });
    const claimed = topic.match(/;ticket-claimed:(\d+)/)?.[1];
    if (claimed && claimed !== i.user.id) return i.reply({ content: "Este ticket ya fue reclamado por otra persona.", ephemeral: true });
    await i.channel.setTopic("ticket-owner:" + ownerId + ";ticket-claimed:" + i.user.id);
    return i.reply({ content: "🙋 " + i.user + " ahora está a cargo de este ticket." }).then(() => true);
  }
  if (i.isButton() && i.customId === "elysian:ticket-close") {
    const c = cfg(i.guildId);
    const topic = i.channel.topic || "";
    const ownerId = topic.split(";")[0].replace("ticket-owner:", "");
    const isSupport = c.ticketSupportRoleId && i.member.roles.cache.has(c.ticketSupportRoleId);
    if (i.user.id !== ownerId && !isSupport && !admin(i)) return i.reply({ content: "Solo quien abrió el ticket o el equipo de soporte puede cerrarlo.", ephemeral: true });
    await i.deferReply({ ephemeral: true });
    await i.channel.setTopic(topic + ";ticket-closed:true");
    await i.channel.setName(("cerrado-" + i.channel.name).slice(0, 100)).catch(() => {});
    await i.channel.permissionOverwrites.edit(ownerId, { SendMessages: false }).catch(() => {});
    await i.message.edit({ components: [] }).catch(() => {});
    return i.editReply("🔒 Ticket archivado. El historial permanece disponible para el equipo.");
  }
  return false;
}

function attach(client) {
  adminFeatures.attach(client);
  communityFeatures.attach(client);
  allInOneFeatures.attach(client);
  musicFeatures.attach(client);
  client.on("guildMemberAdd", async member => {
    const c = cfg(member.guild.id);
    if (member.user.bot && member.guild.systemChannel?.isTextBased()) {
      await member.guild.systemChannel.send("🤖 Se añadió un bot: " + member.user.tag + ". Revisa que sea una integración autorizada.").catch(() => {});
    }
    if (c.autoRoleId) {
      const role = await member.guild.roles.fetch(c.autoRoleId).catch(() => null);
      if (role && role.editable) await member.roles.add(role, "Rol automático de bienvenida").catch(() => {});
    }
    if (c.raidEnabled) {
      const now = Date.now();
      const entries = (recentJoins.get(member.guild.id) || []).filter(t => now - t < 10000);
      entries.push(now); recentJoins.set(member.guild.id, entries);
      if (entries.length === c.raidThreshold) {
        const target = member.guild.systemChannel;
        if (target?.isTextBased()) await target.send("🛡️ **Alerta anti-raid:** entraron " + entries.length + " miembros en 10 segundos. Revisa la actividad del servidor. No se aplicaron sanciones automáticas.");
      }
    }
  });
  client.on("messageCreate", async message => {
    if (!message.guild || message.author.bot) return;
    const c = cfg(message.guild.id);
    if (message.mentions.users.size >= 5 || message.mentions.roles.size >= 3) {
      const key = message.guild.id + ":" + message.author.id;
      const lastAlert = mentionAlerts.get(key) || 0;
      if (Date.now() - lastAlert > 30000) {
        mentionAlerts.set(key, Date.now());
        if (message.guild.systemChannel?.isTextBased()) {
          await message.guild.systemChannel.send("⚠️ Posible mención masiva detectada de " + message.author.tag + ". Revisa el mensaje y la actividad; no se aplicó ninguna sanción automática.").catch(() => {});
        }
      }
    }
    const invite = /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i.test(message.content);
    if (c.inviteFilter && invite && !message.member.permissions.has(PermissionFlagsBits.ManageMessages) && !message.channel.name.toLowerCase().includes("spam")) {
      await message.delete().catch(() => {});
      await message.channel.send({ content: "🔗 " + message.author + ", no se permiten invitaciones de Discord en este canal." }).then(m => setTimeout(() => m.delete().catch(() => {}), 6000)).catch(() => {});
      return;
    }
    const key = message.guild.id + ":" + message.author.id;
    if (Date.now() - (xpCooldown.get(key) || 0) < 60000) return;
    xpCooldown.set(key, Date.now());
    const data = levels[key] ||= { xp: 0, level: 0 };
    data.xp += 10 + Math.floor(Math.random() * 11);
    const newLevel = Math.floor(Math.sqrt(data.xp / 100));
    if (newLevel > data.level) {
      data.level = newLevel;
      await message.channel.send("✨ " + message.author + " ¡subió al nivel **" + newLevel + "**!").catch(() => {});
    }
    saveLevels();
  });
}
module.exports = { commands, handleInteraction, attach };
