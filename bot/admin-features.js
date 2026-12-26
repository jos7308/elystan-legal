const fs = require("node:fs");
const path = require("node:path");
const {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder,
  AuditLogEvent
} = require("discord.js");

const FILE = path.join(__dirname, "admin-settings.json");
let store = {};
try { if (fs.existsSync(FILE)) store = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch {}
const save = () => fs.writeFileSync(FILE, JSON.stringify(store, null, 2));
const cfg = id => store[id] ||= { founderRoleId: null, locks: {}, sanctions: [] };
const isFounder = i => {
  const roleId = cfg(i.guildId).founderRoleId;
  return !!roleId && i.member?.roles?.cache?.has(roleId);
};
const founderOnly = i => cfg(i.guildId).founderRoleId ? isFounder(i) : !!i.memberPermissions?.has(PermissionFlagsBits.Administrator);
function recordSanction(c, record) {
  c.sanctions ||= [];
  const stamp = new Date(record.at || Date.now()).getTime();
  const duplicate = c.sanctions.some(x => x.userId === record.userId && x.type === record.type &&
    Math.abs(new Date(x.at).getTime() - stamp) < 15000);
  if (duplicate) return;
  c.sanctions.push({ ...record, at: new Date(stamp).toISOString() });
  c.sanctions = c.sanctions.slice(-1000);
  save();
}

const commands = [
  new SlashCommandBuilder().setName("founder-rol").setDescription("Configura el rol exclusivo de Founder.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addRoleOption(o => o.setName("rol").setDescription("Rol que tendrá acceso al panel Founder.").setRequired(true)),
  new SlashCommandBuilder().setName("cerrarcanal").setDescription("Cierra un canal de texto para que no puedan escribir.")
    .addChannelOption(o => o.setName("canal").setDescription("Canal que se cerrará; por defecto este canal.").addChannelTypes(ChannelType.GuildText)),
  new SlashCommandBuilder().setName("abrircanal").setDescription("Restaura los permisos anteriores de un canal cerrado.")
    .addChannelOption(o => o.setName("canal").setDescription("Canal que se abrirá; por defecto este canal.").addChannelTypes(ChannelType.GuildText)),
  new SlashCommandBuilder().setName("permitirrol").setDescription("Permite que un rol escriba en un canal cerrado.")
    .addRoleOption(o => o.setName("rol").setDescription("Rol que podrá escribir.").setRequired(true))
    .addChannelOption(o => o.setName("canal").setDescription("Canal cerrado; por defecto este canal.").addChannelTypes(ChannelType.GuildText)),
  new SlashCommandBuilder().setName("quitarrol").setDescription("Quita la excepción de escritura de un rol.")
    .addRoleOption(o => o.setName("rol").setDescription("Rol al que se quitará el permiso.").setRequired(true))
    .addChannelOption(o => o.setName("canal").setDescription("Canal cerrado; por defecto este canal.").addChannelTypes(ChannelType.GuildText)),
  new SlashCommandBuilder().setName("unban").setDescription("Retira el baneo de un usuario usando su ID de Discord.")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption(o => o.setName("usuario-id").setDescription("ID de Discord del usuario baneado.").setRequired(true)),
  new SlashCommandBuilder().setName("historial").setDescription("Consulta las sanciones registradas de un miembro.")
    .addUserOption(o => o.setName("miembro").setDescription("Miembro que quieres consultar.").setRequired(true)),
  new SlashCommandBuilder().setName("stats").setDescription("Muestra las estadísticas actuales del servidor."),
  new SlashCommandBuilder().setName("panel-founder").setDescription("Muestra las herramientas administrativas de Founder.")
];

async function handleInteraction(i) {
  if (!i.isChatInputCommand()) return false;
  const c = cfg(i.guildId);
  if (["advertir", "expulsar", "banear", "silenciar"].includes(i.commandName)) {
    const user = i.options.getUser("miembro", true);
    const reason = i.options.getString("motivo") || "Sin motivo indicado";
    const member = await i.guild.members.fetch(user.id).catch(() => null);
    if (!member) return i.reply({ content: "No pude encontrar a ese miembro en el servidor.", ephemeral: true }).then(() => true);
    if (user.id === i.user.id || user.id === i.client.user.id) return i.reply({ content: "No puedes aplicar esa acción a ti ni al bot.", ephemeral: true }).then(() => true);
    const moderator = await i.guild.members.fetch(i.user.id).catch(() => null);
    if (!moderator) return i.reply({ content: "No pude verificar tus permisos de moderación.", ephemeral: true }).then(() => true);
    if (member.roles.highest.position >= moderator.roles.highest.position && i.guild.ownerId !== i.user.id) return i.reply({ content: "No puedes moderar a alguien con un rol igual o superior al tuyo.", ephemeral: true }).then(() => true);
    if (i.commandName === "advertir") {
      recordSanction(c, { userId: user.id, moderatorId: i.user.id, type: "Advertencia", reason, at: new Date().toISOString() });
      return i.reply({ content: "⚠️ Advertencia registrada para " + user + ". Motivo: " + reason, ephemeral: true }).then(() => true);
    }
    if (i.commandName === "expulsar") {
      await member.kick(reason);
      recordSanction(c, { userId: user.id, moderatorId: i.user.id, type: "Expulsión", reason, at: new Date().toISOString() });
      return i.reply({ content: "👢 " + user.tag + " fue expulsado. Motivo: " + reason, ephemeral: true }).then(() => true);
    }
    if (i.commandName === "banear") {
      await i.guild.members.ban(user.id, { reason });
      recordSanction(c, { userId: user.id, moderatorId: i.user.id, type: "Baneo", reason, at: new Date().toISOString() });
      return i.reply({ content: "🔨 " + user.tag + " fue baneado. Motivo: " + reason, ephemeral: true }).then(() => true);
    }
    const minutes = i.options.getInteger("minutos", true);
    await member.timeout(minutes * 60 * 1000, reason);
    recordSanction(c, { userId: user.id, moderatorId: i.user.id, type: "Tiempo de espera", reason, at: new Date().toISOString() });
    return i.reply({ content: "🔇 " + user.tag + " recibió un tiempo de espera de " + minutes + " minutos. Motivo: " + reason, ephemeral: true }).then(() => true);
  }
  if (i.commandName === "unban") {
    const id = i.options.getString("usuario-id", true).trim();
    if (!/^\d{17,20}$/.test(id)) return i.reply({ content: "Ese ID de Discord no parece válido.", ephemeral: true }).then(() => true);
    await i.guild.members.unban(id, "Baneo retirado por " + i.user.tag);
    recordSanction(c, { userId: id, moderatorId: i.user.id, type: "Desbaneo", reason: "Baneo retirado por " + i.user.tag, at: new Date().toISOString() });
    return i.reply({ content: "🔓 Se retiró el baneo de <@" + id + ">.", ephemeral: true }).then(() => true);
  }
  const name = i.commandName;

  if (name === "panel-founder") {
    if (!founderOnly(i)) return i.reply({ content: "👑 Este panel está reservado al rol Founder.", ephemeral: true }).then(() => true);
    const embed = new EmbedBuilder().setColor(0xB9E8D2).setTitle("👑 Panel Founder • ELYSIAN")
      .setDescription("Herramientas disponibles para administrar el servidor.")
      .addFields(
        { name: "Canales", value: "/cerrarcanal · /abrircanal · /permitirrol · /quitarrol" },
        { name: "Moderación", value: "/historial · /stats · /unban" },
        { name: "Configuración", value: "/founder-rol" }
      ).setFooter({ text: "ELYSIAN • Acceso Founder" });
    return i.reply({ embeds: [embed], ephemeral: true }).then(() => true);
  }

  if (name === "founder-rol") {
    c.founderRoleId = i.options.getRole("rol", true).id;
    save();
    return i.reply({ content: "👑 Rol Founder configurado. Sus miembros podrán usar los controles administrativos.", ephemeral: true }).then(() => true);
  }

  if (["cerrarcanal", "abrircanal", "permitirrol", "quitarrol"].includes(name)) {
    if (!founderOnly(i)) return i.reply({ content: "👑 Este comando está reservado al rol Founder.", ephemeral: true }).then(() => true);
    const channel = i.options.getChannel("canal") || i.channel;
    if (!channel || channel.type !== ChannelType.GuildText) return i.reply({ content: "Selecciona un canal de texto válido.", ephemeral: true }).then(() => true);
    c.locks ||= {};
    if (name === "cerrarcanal") {
      if (!c.locks[channel.id]) {
        c.locks[channel.id] = {
          overwrites: channel.permissionOverwrites.cache.map(o => ({
            id: o.id, type: o.type, allow: o.allow.bitfield.toString(), deny: o.deny.bitfield.toString()
          })),
          allowedRoles: []
        };
      }
      await channel.permissionOverwrites.edit(i.guild.roles.everyone.id, { SendMessages: false, AddReactions: false });
      save();
      return i.reply({ content: "🔒 Canal cerrado: " + channel + ". Usa /permitirrol para dar acceso de escritura a roles específicos.", ephemeral: true }).then(() => true);
    }
    if (name === "abrircanal") {
      const lock = c.locks[channel.id];
      if (!lock) return i.reply({ content: "Ese canal no tiene un cierre registrado por ELYSIAN.", ephemeral: true }).then(() => true);
      await channel.permissionOverwrites.set(lock.overwrites.map(o => ({ id: o.id, type: o.type, allow: BigInt(o.allow), deny: BigInt(o.deny) })), "Restauración de permisos por Founder");
      delete c.locks[channel.id]; save();
      return i.reply({ content: "🔓 Canal abierto. Restauré los permisos que tenía antes del cierre.", ephemeral: true }).then(() => true);
    }
    const role = i.options.getRole("rol", true);
    const lock = c.locks[channel.id];
    if (!lock) return i.reply({ content: "Primero cierra el canal con /cerrarcanal.", ephemeral: true }).then(() => true);
    if (name === "permitirrol") {
      await channel.permissionOverwrites.edit(role.id, { ViewChannel: true, SendMessages: true, AddReactions: true });
      if (!lock.allowedRoles.includes(role.id)) lock.allowedRoles.push(role.id);
      save();
      return i.reply({ content: "🩵 " + role + " ahora puede escribir en " + channel + ".", ephemeral: true }).then(() => true);
    }
    await channel.permissionOverwrites.delete(role.id).catch(() => {});
    lock.allowedRoles = lock.allowedRoles.filter(id => id !== role.id);
    save();
    return i.reply({ content: "Se quitó la excepción de " + role + ". Si tenía permisos previos al cierre, usa /abrircanal para restaurarlos.", ephemeral: true }).then(() => true);
  }

  if (name === "historial") {
    if (!founderOnly(i) && !i.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) {
      return i.reply({ content: "Necesitas permisos de moderación o el rol Founder.", ephemeral: true }).then(() => true);
    }
    const user = i.options.getUser("miembro", true);
    const records = (c.sanctions || []).filter(x => x.userId === user.id).slice(-10).reverse();
    const embed = new EmbedBuilder().setColor(0xB9E8D2).setTitle("📋 Historial de " + user.username)
      .setDescription(records.length ? records.map(x => "**" + x.type + "** · " + new Date(x.at).toLocaleString("es-PR") + "\nMotivo: " + x.reason + "\nModerador: <@" + x.moderatorId + ">").join("\n\n") : "No hay sanciones registradas para este miembro.")
      .setFooter({ text: "Se muestran hasta 10 registros recientes." });
    return i.reply({ embeds: [embed], ephemeral: true }).then(() => true);
  }

  if (name === "stats") {
    const g = i.guild;
    const channels = await g.channels.fetch();
    const members = await g.members.fetch().catch(() => g.members.cache);
    const humans = members.filter(m => !m.user.bot).size;
    const bots = members.filter(m => m.user.bot).size;
    const textCount = channels.filter(x => x?.type === ChannelType.GuildText).size;
    const voiceCount = channels.filter(x => x?.type === ChannelType.GuildVoice).size;
    const tempRoomCount = channels.filter(x => x?.type === ChannelType.GuildVoice && x.name.startsWith("🔊")).size;
    const categoryCount = channels.filter(x => x?.type === ChannelType.GuildCategory).size;
    const openTickets = channels.filter(x => x?.topic?.startsWith("ticket-owner:")).size;
    const embed = new EmbedBuilder().setColor(0xB9E8D2).setTitle("📊 Estadísticas de ELYSIAN")
      .addFields(
        { name: "Miembros", value: String(g.memberCount), inline: true },
        { name: "Personas", value: String(humans), inline: true },
        { name: "Bots", value: String(bots), inline: true },
        { name: "En voz", value: String(g.voiceStates.cache.size), inline: true },
        { name: "Roles", value: String(g.roles.cache.size), inline: true },
        { name: "Canales de texto", value: String(textCount), inline: true },
        { name: "Canales de voz", value: String(voiceCount), inline: true },
        { name: "Salas temporales", value: String(tempRoomCount), inline: true },
        { name: "Categorías", value: String(categoryCount), inline: true },
        { name: "Tickets abiertos", value: String(openTickets), inline: true }
      ).setTimestamp();
    return i.reply({ embeds: [embed], ephemeral: true }).then(() => true);
  }
  return false;
}

function attach(client) {
  client.on("guildAuditLogEntryCreate", (entry, guild) => {
    const c = cfg(guild.id);
    let type = null;
    if (entry.action === AuditLogEvent.MemberKick) type = "Expulsión";
    if (entry.action === AuditLogEvent.MemberBanAdd) type = "Baneo";
    if (entry.action === AuditLogEvent.MemberUpdate && entry.changes?.some(x => x.key === "communication_disabled_until")) type = "Tiempo de espera";
    if (!type || !entry.targetId) return;
    recordSanction(c, {
      userId: entry.targetId,
      moderatorId: entry.executorId || "desconocido",
      type,
      reason: entry.reason || "Sin motivo indicado",
      at: entry.createdAt?.toISOString?.() || new Date().toISOString()
    });
  });
}

module.exports = { commands, handleInteraction, attach };
