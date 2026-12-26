const fs = require("node:fs");
const path = require("node:path");
const {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder,
  ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");

const FILE = path.join(__dirname, "community-settings.json");
let data = {};
try { if (fs.existsSync(FILE)) data = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch {}
const save = () => fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
const cfg = id => {
  const current = data[id] ||= { suggestionChannelId: null, reportChannelId: null };
  current.rolePanels ||= {};
  current.temporaryRoles ||= [];
  return current;
};
const isAdmin = i => i.memberPermissions?.has(PermissionFlagsBits.Administrator);
const commands = [
  new SlashCommandBuilder().setName("sugerencias-config").setDescription("Configura el canal donde se publican las sugerencias.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(o => o.setName("canal").setDescription("Canal de sugerencias.").addChannelTypes(ChannelType.GuildText).setRequired(true)),
  new SlashCommandBuilder().setName("sugerir").setDescription("Envía una sugerencia para la comunidad.")
    .addStringOption(o => o.setName("idea").setDescription("Describe tu sugerencia.").setMinLength(5).setMaxLength(1500).setRequired(true)),
  new SlashCommandBuilder().setName("reportes-config").setDescription("Configura el canal privado de reportes.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(o => o.setName("canal").setDescription("Canal donde llegarán los reportes.").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addRoleOption(o => o.setName("rol").setDescription("Rol del equipo que podrá ver los reportes.").setRequired(true)),
  new SlashCommandBuilder().setName("reportar").setDescription("Envía un reporte privado al equipo.")
    .addUserOption(o => o.setName("miembro").setDescription("Persona relacionada con el reporte.").setRequired(true))
    .addStringOption(o => o.setName("motivo").setDescription("Explica lo ocurrido.").setMinLength(10).setMaxLength(1500).setRequired(true)),
  new SlashCommandBuilder().setName("encuesta").setDescription("Publica una encuesta sencilla.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(o => o.setName("pregunta").setDescription("Pregunta de la encuesta.").setMaxLength(200).setRequired(true))
    .addStringOption(o => o.setName("opcion1").setDescription("Primera opción.").setMaxLength(80).setRequired(true))
    .addStringOption(o => o.setName("opcion2").setDescription("Segunda opción.").setMaxLength(80).setRequired(true))
    .addStringOption(o => o.setName("opcion3").setDescription("Tercera opción (opcional).").setMaxLength(80)),
  new SlashCommandBuilder().setName("evento-anuncio").setDescription("Publica un anuncio de evento.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageEvents)
    .addStringOption(o => o.setName("titulo").setDescription("Nombre del evento.").setMaxLength(100).setRequired(true))
    .addStringOption(o => o.setName("fecha").setDescription("Fecha y hora, por ejemplo: sábado 7:00 p. m.").setMaxLength(100).setRequired(true))
    .addStringOption(o => o.setName("descripcion").setDescription("Detalles del evento.").setMaxLength(1500).setRequired(true)),
  new SlashCommandBuilder().setName("rol-temporal").setDescription("Asigna un rol durante un tiempo limitado.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption(o => o.setName("miembro").setDescription("Miembro que recibirá el rol.").setRequired(true))
    .addRoleOption(o => o.setName("rol").setDescription("Rol temporal.").setRequired(true))
    .addIntegerOption(o => o.setName("minutos").setDescription("Duración entre 1 y 10080 minutos.").setMinValue(1).setMaxValue(10080).setRequired(true)),
  new SlashCommandBuilder().setName("roles-panel").setDescription("Publica un menú para que los miembros elijan roles.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addChannelOption(o => o.setName("canal").setDescription("Canal donde irá el menú.").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addRoleOption(o => o.setName("rol1").setDescription("Primer rol disponible.").setRequired(true))
    .addRoleOption(o => o.setName("rol2").setDescription("Segundo rol disponible."))
    .addRoleOption(o => o.setName("rol3").setDescription("Tercer rol disponible."))
    .addRoleOption(o => o.setName("rol4").setDescription("Cuarto rol disponible."))
    .addRoleOption(o => o.setName("rol5").setDescription("Quinto rol disponible."))
].map(x => x.toJSON());

async function handleInteraction(i) {
  const guild = i.guild;
  if (!guild) return false;
  const c = cfg(guild.id);
  if (i.isChatInputCommand()) {
    if (i.commandName === "sugerencias-config") {
      c.suggestionChannelId = i.options.getChannel("canal", true).id;
      save();
      return i.reply({ content: "🩵 Canal de sugerencias configurado.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "sugerir") {
      if (!c.suggestionChannelId) return i.reply({ content: "El equipo todavía no configuró el canal de sugerencias.", ephemeral: true }).then(() => true);
      const channel = await guild.channels.fetch(c.suggestionChannelId).catch(() => null);
      if (!channel?.isTextBased()) return i.reply({ content: "El canal configurado ya no existe. Pide al equipo que lo configure otra vez.", ephemeral: true }).then(() => true);
      const idea = i.options.getString("idea", true);
      const embed = new EmbedBuilder().setColor(0xB9E8D2).setTitle("💡 Nueva sugerencia")
        .setDescription(idea).addFields({ name: "Enviada por", value: i.user.tag }).setFooter({ text: "ELYSIAN • Sugerencias" }).setTimestamp();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("elysian:suggestion:accept").setLabel("Aceptar").setEmoji("🩵").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId("elysian:suggestion:consider").setLabel("En consideración").setEmoji("💭").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("elysian:suggestion:reject").setLabel("Rechazar").setEmoji("✖️").setStyle(ButtonStyle.Danger)
      );
      await channel.send({ embeds: [embed], components: [row] });
      return i.reply({ content: "🩵 Tu sugerencia fue enviada al equipo.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "reportes-config") {
      const channel = i.options.getChannel("canal", true);
      const role = i.options.getRole("rol", true);
      if (!role.editable || role.managed) return i.reply({ content: "El bot no puede administrar ese rol. Sube su rol por encima del rol del equipo e inténtalo otra vez.", ephemeral: true }).then(() => true);
      await channel.permissionOverwrites.edit(guild.roles.everyone.id, { ViewChannel: false });
      await channel.permissionOverwrites.edit(role.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
      await channel.permissionOverwrites.edit(i.client.user.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
      c.reportChannelId = channel.id;
      c.reportRoleId = role.id;
      save();
      return i.reply({ content: "🔒 Canal configurado: @everyone no puede verlo y se dio acceso al rol " + role + " y al bot. Revisa que no existan otros permisos explícitos de acceso.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "reportar") {
      if (!c.reportChannelId) return i.reply({ content: "El equipo todavía no configuró el canal de reportes.", ephemeral: true }).then(() => true);
      const channel = await guild.channels.fetch(c.reportChannelId).catch(() => null);
      if (!channel?.isTextBased()) return i.reply({ content: "El canal de reportes ya no existe. Pide al equipo que lo configure otra vez.", ephemeral: true }).then(() => true);
      const target = i.options.getUser("miembro", true);
      const reason = i.options.getString("motivo", true);
      const embed = new EmbedBuilder().setColor(0xE8C58D).setTitle("🚩 Nuevo reporte")
        .addFields(
          { name: "Reportado por", value: i.user.tag, inline: true },
          { name: "Miembro señalado", value: target.tag, inline: true },
          { name: "Motivo", value: reason }
        ).setFooter({ text: "ELYSIAN • Reportes privados" }).setTimestamp();
      await channel.send({ embeds: [embed] });
      return i.reply({ content: "🔒 Tu reporte fue enviado de forma privada al equipo.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "encuesta") {
      const question = i.options.getString("pregunta", true);
      const options = [
        i.options.getString("opcion1", true),
        i.options.getString("opcion2", true),
        i.options.getString("opcion3")
      ].filter(Boolean);
      const emojis = ["1️⃣", "2️⃣", "3️⃣"];
      const embed = new EmbedBuilder().setColor(0xB9E8D2).setTitle("📊 " + question)
        .setDescription(options.map((v, n) => emojis[n] + " " + v).join("\n\n"))
        .setFooter({ text: "Reacciona para votar • ELYSIAN" }).setTimestamp();
      const message = await i.channel.send({ embeds: [embed] });
      for (let n = 0; n < options.length; n++) await message.react(emojis[n]).catch(() => {});
      return i.reply({ content: "📊 Encuesta publicada.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "evento-anuncio") {
      const title = i.options.getString("titulo", true);
      const date = i.options.getString("fecha", true);
      const description = i.options.getString("descripcion", true);
      const embed = new EmbedBuilder().setColor(0xB9E8D2).setTitle("📅 " + title)
        .setDescription(description).addFields({ name: "Fecha y hora", value: date })
        .setFooter({ text: "ELYSIAN • Eventos" }).setTimestamp();
      await i.channel.send({ embeds: [embed] });
      return i.reply({ content: "📅 Anuncio del evento publicado. Este comando anuncia el evento, no crea un evento programado de Discord.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "rol-temporal") {
      const target = i.options.getMember("miembro", true);
      const role = i.options.getRole("rol", true);
      const minutes = i.options.getInteger("minutos", true);
      if (!role.editable || role.managed || role.id === guild.roles.everyone.id) {
        return i.reply({ content: "El bot no puede administrar ese rol. Revisa la jerarquía de roles.", ephemeral: true }).then(() => true);
      }
      if (target.id === i.client.user.id) return i.reply({ content: "No puedes asignar roles temporales al propio bot.", ephemeral: true }).then(() => true);
      await target.roles.add(role, "Rol temporal asignado por " + i.user.tag);
      const entry = { userId: target.id, roleId: role.id, expiresAt: Date.now() + minutes * 60000 };
      c.temporaryRoles ||= [];
      c.temporaryRoles = c.temporaryRoles.filter(x => !(x.userId === target.id && x.roleId === role.id));
      c.temporaryRoles.push(entry);
      save();
      scheduleTemporaryRole(i.client, guild.id, entry);
      return i.reply({ content: "⏳ Se asignó " + role + " a " + target + " durante " + minutes + " minutos.", ephemeral: true }).then(() => true);
    }
    if (i.commandName === "roles-panel") {
      const channel = i.options.getChannel("canal", true);
      const roles = [1, 2, 3, 4, 5].map(n => i.options.getRole("rol" + n)).filter(Boolean);
      const valid = roles.filter(r => r.id !== guild.roles.everyone.id && r.editable && !r.managed);
      if (!valid.length) return i.reply({ content: "No hay roles válidos que el bot pueda administrar. Revisa la jerarquía de roles.", ephemeral: true }).then(() => true);
      const panelId = Date.now().toString(36);
      c.rolePanels[panelId] = valid.map(r => r.id);
      save();
      const menu = new StringSelectMenuBuilder().setCustomId("elysian:role-menu:" + panelId)
        .setPlaceholder("Elige los roles que quieres tener").setMinValues(0).setMaxValues(valid.length)
        .addOptions(valid.map(r => ({ label: r.name.slice(0, 100), value: r.id })));
      await channel.send({
        embeds: [new EmbedBuilder().setColor(0xB9E8D2).setTitle("🩵 Roles de la comunidad")
          .setDescription("Selecciona los roles que quieras añadirte. Puedes volver a cambiar tu selección cuando quieras.")],
        components: [new ActionRowBuilder().addComponents(menu)]
      });
      return i.reply({ content: "🩵 Panel de roles publicado en " + channel + ".", ephemeral: true }).then(() => true);
    }
  }
  if (i.isButton() && i.customId.startsWith("elysian:suggestion:")) {
    if (!i.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
      return i.reply({ content: "Solo el equipo autorizado puede revisar sugerencias.", ephemeral: true });
    }
    const action = i.customId.split(":")[2];
    const states = {
      accept: { title: "🩵 Sugerencia aceptada", color: 0x75C9A5 },
      consider: { title: "💭 Sugerencia en consideración", color: 0xB9E8D2 },
      reject: { title: "✖️ Sugerencia rechazada", color: 0xE89AAB }
    };
    const state = states[action];
    if (!state) return i.reply({ content: "Estado de sugerencia no válido.", ephemeral: true });
    const original = i.message.embeds[0];
    if (!original) return i.reply({ content: "No encontré la sugerencia original.", ephemeral: true });
    const updated = EmbedBuilder.from(original).setTitle(state.title).setColor(state.color)
      .addFields({ name: "Revisada por", value: i.user.tag });
    return i.update({ embeds: [updated], components: [] });
  }
  if (i.isStringSelectMenu() && i.customId.startsWith("elysian:role-menu:")) {
    const panelId = i.customId.split(":")[2];
    const allowed = c.rolePanels[panelId];
    if (!allowed) return i.reply({ content: "Este panel ya no está disponible.", ephemeral: true });
    const selected = new Set(i.values);
    if ([...selected].some(id => !allowed.includes(id))) return i.reply({ content: "Selección no válida.", ephemeral: true });
    const member = await guild.members.fetch(i.user.id);
    const botMember = guild.members.me;
    const toAdd = [...selected].filter(id => !member.roles.cache.has(id));
    const toRemove = allowed.filter(id => !selected.has(id) && member.roles.cache.has(id));
    const manageable = [...toAdd, ...toRemove].filter(id => {
      const role = guild.roles.cache.get(id);
      return role && role.editable && !role.managed && botMember?.roles.highest.position > role.position;
    });
    for (const id of toAdd.filter(id => manageable.includes(id))) await member.roles.add(id, "Selección de roles del panel");
    for (const id of toRemove.filter(id => manageable.includes(id))) await member.roles.remove(id, "Actualización de roles del panel");
    return i.reply({ content: "🩵 Tus roles fueron actualizados.", ephemeral: true });
  }
  return false;
}

function scheduleTemporaryRole(client, guildId, entry) {
  const delay = Math.max(0, entry.expiresAt - Date.now());
  setTimeout(async () => {
    const current = cfg(guildId);
    const stillActive = (current.temporaryRoles || []).some(x =>
      x.userId === entry.userId && x.roleId === entry.roleId && x.expiresAt === entry.expiresAt
    );
    if (!stillActive) return;
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    const member = guild ? await guild.members.fetch(entry.userId).catch(() => null) : null;
    if (member?.roles.cache.has(entry.roleId)) await member.roles.remove(entry.roleId, "Rol temporal expirado").catch(() => {});
    current.temporaryRoles = (current.temporaryRoles || []).filter(x =>
      !(x.userId === entry.userId && x.roleId === entry.roleId && x.expiresAt === entry.expiresAt)
    );
    save();
  }, delay);
}

function attach(client) {
  client.once("ready", () => {
    for (const [guildId, settings] of Object.entries(data)) {
      for (const entry of settings.temporaryRoles || []) scheduleTemporaryRole(client, guildId, entry);
    }
  });
}

module.exports = { commands, handleInteraction, attach };
