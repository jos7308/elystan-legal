const fs = require("node:fs");
const path = require("node:path");
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require("discord.js");
const FILE = path.join(__dirname, "all-in-one-data.json");
let db = { users: {}, giveaways: {} };
try { db = { ...db, ...JSON.parse(fs.readFileSync(FILE, "utf8")) }; } catch {}
const save = () => fs.writeFileSync(FILE, JSON.stringify(db, null, 2));
const key = (g,u) => g + ":" + u;
const profile = (g,u) => db.users[key(g,u)] ||= { coins:100, dailyAt:0, workAt:0, pet:null, partner:null, inventory:[] };
const commands = [
 new SlashCommandBuilder().setName("sorteo").setDescription("Crea o finaliza sorteos.")
  .addSubcommand(s=>s.setName("crear").setDescription("Publica un sorteo.")
   .addStringOption(o=>o.setName("premio").setDescription("Premio").setMaxLength(150).setRequired(true))
   .addIntegerOption(o=>o.setName("ganadores").setDescription("Cantidad de ganadores").setMinValue(1).setMaxValue(10).setRequired(true))
   .addIntegerOption(o=>o.setName("duracion").setDescription("Duración en minutos").setMinValue(1).setMaxValue(10080).setRequired(true)))
  .addSubcommand(s=>s.setName("terminar").setDescription("Finaliza un sorteo.")
   .addStringOption(o=>o.setName("id").setDescription("ID del sorteo").setRequired(true))),
 new SlashCommandBuilder().setName("daily").setDescription("Reclama monedas diarias."),
 new SlashCommandBuilder().setName("balance").setDescription("Consulta tu saldo.").addUserOption(o=>o.setName("miembro").setDescription("Miembro")),
 new SlashCommandBuilder().setName("work").setDescription("Trabaja para ganar monedas."),
 new SlashCommandBuilder().setName("pay").setDescription("Envía monedas.")
  .addUserOption(o=>o.setName("miembro").setDescription("Destinatario").setRequired(true))
  .addIntegerOption(o=>o.setName("cantidad").setDescription("Cantidad").setMinValue(1).setRequired(true)),
 new SlashCommandBuilder().setName("shop").setDescription("Mira la tienda."),
 new SlashCommandBuilder().setName("buy").setDescription("Compra un artículo.")
  .addStringOption(o=>o.setName("articulo").setDescription("Artículo").setRequired(true)
   .addChoices({name:"Galleta",value:"treat"},{name:"Juguete",value:"toy"},{name:"Accesorio",value:"accessory"})),
 new SlashCommandBuilder().setName("pet").setDescription("Sistema de mascotas.")
  .addSubcommand(s=>s.setName("adoptar").setDescription("Adopta una mascota.")
   .addStringOption(o=>o.setName("nombre").setDescription("Nombre").setMaxLength(24).setRequired(true))
   .addStringOption(o=>o.setName("tipo").setDescription("Tipo").addChoices({name:"Gato",value:"Gato"},{name:"Perro",value:"Perro"},{name:"Conejo",value:"Conejo"},{name:"Zorro",value:"Zorro"},{name:"Dragón",value:"Dragón"})))
  .addSubcommand(s=>s.setName("ver").setDescription("Mira tu mascota."))
  .addSubcommand(s=>s.setName("cuidar").setDescription("Cuida a tu mascota.")),
 new SlashCommandBuilder().setName("perfil-social").setDescription("Muestra un perfil.")
  .addUserOption(o=>o.setName("miembro").setDescription("Miembro")),
 new SlashCommandBuilder().setName("propuesta").setDescription("Envía una propuesta.")
  .addUserOption(o=>o.setName("miembro").setDescription("Persona").setRequired(true)),
 new SlashCommandBuilder().setName("divorcio").setDescription("Finaliza tu relación registrada."),
 new SlashCommandBuilder().setName("coinflip").setDescription("Lanza una moneda."),
 new SlashCommandBuilder().setName("8ball").setDescription("Pregunta algo.")
  .addStringOption(o=>o.setName("pregunta").setDescription("Pregunta").setMaxLength(250).setRequired(true)),
 new SlashCommandBuilder().setName("rps").setDescription("Piedra, papel o tijera.")
  .addStringOption(o=>o.setName("eleccion").setDescription("Tu elección").addChoices({name:"Piedra",value:"piedra"},{name:"Papel",value:"papel"},{name:"Tijera",value:"tijera"}).setRequired(true)),
 new SlashCommandBuilder().setName("abrazo").setDescription("Envía un abrazo amistoso.")
  .addUserOption(o=>o.setName("miembro").setDescription("Destinatario").setRequired(true))
].map(x=>x.toJSON());

async function finishGiveaway(g) {
 if (!g || g.ended) return;
 g.ended=true;
 const entrants=[...new Set(g.entries||[])], winners=[];
 while(entrants.length && winners.length<g.winners) winners.push(entrants.splice(Math.floor(Math.random()*entrants.length),1)[0]);
 save();
 const channel=await clientRef.channels.fetch(g.channelId).catch(()=>null);
 const message=channel?await channel.messages.fetch(g.messageId).catch(()=>null):null;
 if(message) {
  await message.edit({embeds:[new EmbedBuilder().setColor(0xB9E8D2).setTitle("Sorteo finalizado")
   .setDescription("Premio: "+g.prize+"\nGanadores: "+(winners.length?winners.map(x=>"<@"+x+">").join(", "):"Sin participantes")+"\nParticipantes: "+g.entries.length)],components:[]}).catch(()=>{});
  if(winners.length) await channel.send("Felicidades "+winners.map(x=>"<@"+x+">").join(", ")+"! Ganaron "+g.prize+".");
 }
}
let clientRef;
async function handleInteraction(i) {
 if(i.isButton() && i.customId.startsWith("elysian:giveaway:")) {
  const g=db.giveaways[i.customId.split(":")[2]];
  if(!g||g.ended) return i.reply({content:"Este sorteo terminó.",ephemeral:true});
  if(g.entries.includes(i.user.id)) return i.reply({content:"Ya estás participando.",ephemeral:true});
  g.entries.push(i.user.id); save();
  return i.reply({content:"¡Ya estás participando! 🍀",ephemeral:true});
 }
 if(i.isButton() && i.customId.startsWith("elysian:marry:")) {
  const bits=i.customId.split(":"), target=bits[2], proposer=bits[3];
  if(i.user.id!==target) return i.reply({content:"Esta propuesta no está dirigida a ti.",ephemeral:true});
  const a=profile(i.guildId,proposer), b=profile(i.guildId,target);
  if(a.partner||b.partner) return i.reply({content:"Una de las personas ya tiene pareja registrada.",ephemeral:true});
  a.partner=target; b.partner=proposer; a.marriedAt=b.marriedAt=Date.now(); save();
  await i.message.edit({content:"💍 ¡Aceptaron la propuesta! <@"+proposer+"> y <@"+target+"> ahora son pareja en ELYSIAN.",components:[]});
  return i.reply({content:"¡Felicidades! 💚",ephemeral:true});
 }
 if(i.isButton() && i.customId.startsWith("elysian:marry-no:")) {
  const bits=i.customId.split(":");
  if(i.user.id!==bits[2]) return i.reply({content:"Esta propuesta no está dirigida a ti.",ephemeral:true});
  await i.message.edit({content:"La propuesta fue rechazada. 💚",components:[]});
  return i.reply({content:"Respuesta enviada.",ephemeral:true});
 }
 if(!i.isChatInputCommand()) return false;
 const g=i.guildId,u=i.user.id,p=profile(g,u);
 switch(i.commandName) {
 case "sorteo": {
  if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return i.reply({content:"Necesitas permiso de gestionar el servidor.",ephemeral:true});
  if(i.options.getSubcommand()==="terminar") {
   const item=db.giveaways[i.options.getString("id",true)];
   if(!item||item.guildId!==g) return i.reply({content:"No encontré ese sorteo.",ephemeral:true});
   if(item.ended) return i.reply({content:"Ese sorteo ya terminó.",ephemeral:true});
   await finishGiveaway(item); return i.reply({content:"Sorteo finalizado.",ephemeral:true});
  }
  const prize=i.options.getString("premio",true), winners=i.options.getInteger("ganadores",true), mins=i.options.getInteger("duracion",true);
  const id=Date.now().toString(36), item={id,guildId:g,channelId:i.channelId,messageId:null,prize,winners,endsAt:Date.now()+mins*60000,entries:[],ended:false};
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("elysian:giveaway:"+id).setLabel("Participar").setEmoji("🎉").setStyle(ButtonStyle.Success));
  const msg=await i.channel.send({embeds:[new EmbedBuilder().setColor(0xB9E8D2).setTitle("🎉 Sorteo ELYSIAN")
   .setDescription("Premio: **"+prize+"**\nGanadores: "+winners+"\nTermina: <t:"+Math.floor(item.endsAt/1000)+":R>\nParticipantes: 0").setFooter({text:"ID: "+id})],components:[row]});
  item.messageId=msg.id; db.giveaways[id]=item; save();
  setTimeout(()=>finishGiveaway(item).catch(console.error),mins*60000);
  return i.reply({content:"Sorteo publicado. ID: "+id,ephemeral:true});
 }
 case "daily": {
  const remaining=86400000-(Date.now()-p.dailyAt);
  if(remaining>0) return i.reply({content:"Vuelve en "+Math.ceil(remaining/3600000)+" hora(s).",ephemeral:true});
  p.coins+=150;p.dailyAt=Date.now();save();return i.reply({content:"💚 Recibiste 150 monedas. Saldo: "+p.coins,ephemeral:true});
 }
 case "balance": {
  const who=i.options.getUser("miembro")||i.user, q=profile(g,who.id);
  return i.reply({embeds:[new EmbedBuilder().setColor(0xB9E8D2).setTitle("Monedero de "+who.username).setDescription("💰 "+q.coins+" monedas")],ephemeral:true});
 }
 case "work": {
  const remaining=3600000-(Date.now()-p.workAt);
  if(remaining>0) return i.reply({content:"Vuelve en "+Math.ceil(remaining/60000)+" minuto(s).",ephemeral:true});
  const earned=50+Math.floor(Math.random()*101);p.coins+=earned;p.workAt=Date.now();save();
  return i.reply({content:"🧰 Ganaste "+earned+" monedas. Saldo: "+p.coins,ephemeral:true});
 }
 case "pay": {
  const who=i.options.getUser("miembro",true), amount=i.options.getInteger("cantidad",true);
  if(who.bot||who.id===u) return i.reply({content:"Elige a otra persona.",ephemeral:true});
  if(p.coins<amount) return i.reply({content:"No tienes suficientes monedas.",ephemeral:true});
  p.coins-=amount;profile(g,who.id).coins+=amount;save();return i.reply({content:"Enviaste "+amount+" monedas a "+who+".",ephemeral:true});
 }
 case "shop": return i.reply({embeds:[new EmbedBuilder().setColor(0xB9E8D2).setTitle("Tienda ELYSIAN").setDescription("🍪 treat — Galleta: 40 monedas\n🧸 toy — Juguete: 80 monedas\n🎀 accessory — Accesorio: 120 monedas\nUsa /buy para comprar.")],ephemeral:true});
 case "buy": {
  const item=i.options.getString("articulo",true), price={treat:40,toy:80,accessory:120}[item];
  if(p.coins<price) return i.reply({content:"No tienes suficientes monedas.",ephemeral:true});
  p.coins-=price;p.inventory.push(item);save();return i.reply({content:"Compraste "+item+".",ephemeral:true});
 }
 case "pet": {
  const sub=i.options.getSubcommand();
  if(sub==="adoptar") {
   if(p.pet) return i.reply({content:"Ya tienes a "+p.pet.name+".",ephemeral:true});
   p.pet={name:i.options.getString("nombre",true),type:i.options.getString("tipo")||"Gato",happiness:50};save();
   return i.reply({content:"🐾 Adoptaste a "+p.pet.name+".",ephemeral:true});
  }
  if(!p.pet) return i.reply({content:"Primero usa /pet adoptar.",ephemeral:true});
  if(sub==="cuidar") {
   const idx=p.inventory.findIndex(x=>x==="treat"||x==="toy");
   if(idx<0) return i.reply({content:"Compra una galleta o juguete en /shop.",ephemeral:true});
   const item=p.inventory.splice(idx,1)[0];p.pet.happiness=Math.min(100,p.pet.happiness+(item==="treat"?15:25));save();
   return i.reply({content:"💚 Cuidaste a "+p.pet.name+". Felicidad: "+p.pet.happiness+"/100.",ephemeral:true});
  }
  return i.reply({embeds:[new EmbedBuilder().setColor(0xB9E8D2).setTitle("🐾 "+p.pet.name).setDescription(p.pet.type+"\nFelicidad: "+p.pet.happiness+"/100")],ephemeral:true});
 }
 case "perfil-social": {
  const who=i.options.getUser("miembro")||i.user,q=profile(g,who.id);
  return i.reply({embeds:[new EmbedBuilder().setColor(0xB9E8D2).setTitle("Perfil de "+who.username).setThumbnail(who.displayAvatarURL())
   .addFields({name:"Monedas",value:String(q.coins),inline:true},{name:"Mascota",value:q.pet?q.pet.name:"Ninguna",inline:true},{name:"Pareja",value:q.partner?"<@"+q.partner+">":"Ninguna",inline:true})],ephemeral:true});
 }
 case "propuesta": {
  const who=i.options.getUser("miembro",true), other=profile(g,who.id);
  if(who.bot||who.id===u) return i.reply({content:"Elige a otra persona.",ephemeral:true});
  if(p.partner||other.partner) return i.reply({content:"Una de las personas ya tiene pareja registrada.",ephemeral:true});
  const row=new ActionRowBuilder().addComponents(
   new ButtonBuilder().setCustomId("elysian:marry:"+who.id+":"+u).setLabel("Aceptar").setEmoji("💍").setStyle(ButtonStyle.Success),
   new ButtonBuilder().setCustomId("elysian:marry-no:"+who.id+":"+u).setLabel("Ahora no").setStyle(ButtonStyle.Secondary));
  return i.reply({content:who+", "+i.user.username+" te envió una propuesta. ¿Aceptas?",components:[row]});
 }
 case "divorcio": {
  if(!p.partner) return i.reply({content:"No tienes pareja registrada.",ephemeral:true});
  const other=profile(g,p.partner);other.partner=null;other.marriedAt=null;p.partner=null;p.marriedAt=null;save();
  return i.reply({content:"Tu estado social fue actualizado.",ephemeral:true});
 }
 case "coinflip": return i.reply("🪙 Salió **"+(Math.random()<0.5?"cara":"cruz")+"**.");
 case "8ball": {
  const answers=["Sí, definitivamente.","Todo apunta a que sí.","Puede ser.","Pregunta más tarde.","No parece probable.","Las señales dicen que no.","Es un misterio. ✨"];
  return i.reply("🎱 "+answers[Math.floor(Math.random()*answers.length)]);
 }
 case "rps": {
  const choices=["piedra","papel","tijera"], bot=choices[Math.floor(Math.random()*3)], you=i.options.getString("eleccion",true);
  const win=you===bot?"Empate.":((you==="piedra"&&bot==="tijera")||(you==="papel"&&bot==="piedra")||(you==="tijera"&&bot==="papel"))?"¡Ganaste!":"Ganó ELYSIAN.";
  return i.reply("Elegiste **"+you+"** y ELYSIAN **"+bot+"**. "+win);
 }
 case "abrazo": {
  const who=i.options.getUser("miembro",true);
  if(who.id===u) return i.reply({content:"¡Un abrazo simbólico para ti también! 💚",ephemeral:true});
  return i.reply("🫂 "+i.user+" le envía un abrazo amistoso a "+who+".");
 }
 }
 return false;
}
function attach(client) {
 clientRef=client;
 client.once("ready",()=>{for(const item of Object.values(db.giveaways)){if(!item.ended)setTimeout(()=>finishGiveaway(item).catch(console.error),Math.max(0,item.endsAt-Date.now()));}});
}
module.exports={commands,handleInteraction,attach};
