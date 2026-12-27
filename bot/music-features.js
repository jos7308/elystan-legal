const {
 SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits
} = require("discord.js");
const {
 joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus,
 VoiceConnectionStatus, entersState, NoSubscriberBehavior
} = require("@discordjs/voice");
const play = require("play-dl");
const queues = new Map();
const commands = [
 new SlashCommandBuilder().setName("play").setDescription("Reproduce música en tu canal de voz.")
  .addStringOption(o=>o.setName("cancion").setDescription("Nombre o URL de la canción.").setMaxLength(300).setRequired(true)),
 new SlashCommandBuilder().setName("skip").setDescription("Salta la canción actual."),
 new SlashCommandBuilder().setName("pause").setDescription("Pausa la reproducción."),
 new SlashCommandBuilder().setName("resume").setDescription("Reanuda la reproducción."),
 new SlashCommandBuilder().setName("stop").setDescription("Detiene la música y limpia la cola."),
 new SlashCommandBuilder().setName("queue").setDescription("Muestra la cola de reproducción."),
 new SlashCommandBuilder().setName("volume").setDescription("Cambia el volumen.")
  .addIntegerOption(o=>o.setName("nivel").setDescription("Volumen entre 1 y 100.").setMinValue(1).setMaxValue(100).setRequired(true))
].map(x=>x.toJSON());
function getQueue(guildId) { return queues.get(guildId); }
async function playNext(guildId) {
 const q=queues.get(guildId);
 if(!q) return;
 const track=q.tracks.shift();
 if(!track) { q.textChannel.send("🎵 La cola terminó.").catch(()=>{}); q.connection.destroy(); queues.delete(guildId); return; }
 try {
  const source=await play.stream(track.url,{discordPlayerCompatibility:true});
  const resource=createAudioResource(source.stream,{inputType:source.type,inlineVolume:true});
  resource.volume.setVolume(q.volume);
  q.player.play(resource);
  q.current=track;
  q.textChannel.send({embeds:[new EmbedBuilder().setColor(0xB9E8D2).setTitle("🎶 Reproduciendo").setDescription("**"+track.title+"**").setURL(track.url).setFooter({text:"Solicitada por "+track.requester})]}).catch(()=>{});
 } catch(error) {
  q.textChannel.send("No pude reproducir **"+track.title+"**. Intentaré con la siguiente canción.").catch(()=>{});
  return playNext(guildId);
 }
}
async function handleInteraction(i) {
 if(!i.isChatInputCommand()) return false;
 const name=i.commandName;
 if(!["play","skip","pause","resume","stop","queue","volume"].includes(name)) return false;
 const guildId=i.guildId;
 let q=queues.get(guildId);
 if(name==="play") {
  const voice=i.member.voice?.channel;
  if(!voice) return i.reply({content:"Entra primero a un canal de voz.",ephemeral:true});
  await i.deferReply();
  const query=i.options.getString("cancion",true);
  let result;
  try {
   if(play.yt_validate(query)==="video") {
    const info=await play.video_basic_info(query);
    result=[{title:info.video_details.title,url:info.video_details.url}];
   } else {
    const found=await play.search(query,{limit:1});
    result=found.map(x=>({title:x.title,url:x.url}));
   }
  } catch(error) { return i.editReply("No pude encontrar esa canción. Prueba con otro nombre o enlace."); }
  if(!result?.length) return i.editReply("No encontré resultados para esa búsqueda.");
  const track={...result[0],requester:i.user.username};
  if(!q) {
   const connection=joinVoiceChannel({channelId:voice.id,guildId,adapterCreator:i.guild.voiceAdapterCreator,selfDeaf:true});
   try { await entersState(connection,VoiceConnectionStatus.Ready,20000); }
   catch(error) { connection.destroy(); return i.editReply("No pude conectarme al canal de voz. Revisa mis permisos."); }
   const player=createAudioPlayer({behaviors:{noSubscriber:NoSubscriberBehavior.Pause}});
   connection.subscribe(player);
   q={connection,player,tracks:[],current:null,textChannel:i.channel,volume:0.5};
   queues.set(guildId,q);
   player.on(AudioPlayerStatus.Idle,()=>playNext(guildId));
   player.on("error",error=>{console.error("Music player:",error.message);playNext(guildId);});
  } else if(q.connection.joinConfig.channelId!==voice.id) {
   return i.editReply("Únete al mismo canal de voz donde está ELYSIAN para añadir canciones.");
  }
  q.tracks.push(track);
  if(!q.current && q.player.state.status===AudioPlayerStatus.Idle) await playNext(guildId);
  return i.editReply("🎵 Añadí **"+track.title+"** a la cola.");
 }
 if(!q) return i.reply({content:"No hay música reproduciéndose.",ephemeral:true});
 const voice=i.member.voice?.channel;
 if(!voice || voice.id!==q.connection.joinConfig.channelId) return i.reply({content:"Entra al canal de voz donde está sonando la música.",ephemeral:true});
 if(name==="skip") { q.player.stop(true); return i.reply("⏭️ Canción saltada."); }
 if(name==="pause") { q.player.pause(); return i.reply("⏸️ Música pausada."); }
 if(name==="resume") { q.player.unpause(); return i.reply("▶️ Música reanudada."); }
 if(name==="stop") { q.tracks=[];q.current=null;q.player.stop(true);q.connection.destroy();queues.delete(guildId);return i.reply("⏹️ Música detenida y cola vaciada."); }
 if(name==="volume") {
  q.volume=i.options.getInteger("nivel",true)/100;
  const resource=q.player.state.resource;
  if(resource?.volume) resource.volume.setVolume(q.volume);
  return i.reply("🔊 Volumen establecido en "+Math.round(q.volume*100)+"%.");
 }
 if(name==="queue") {
  const lines=q.tracks.slice(0,10).map((t,n)=>(n+1)+". "+t.title);
  return i.reply({embeds:[new EmbedBuilder().setColor(0xB9E8D2).setTitle("🎶 Cola de ELYSIAN")
   .setDescription("Ahora: "+(q.current?q.current.title:"Nada")+"\n\n"+(lines.join("\n")||"No hay más canciones en cola."))],ephemeral:true});
 }
 return false;
}
function attach() {}
module.exports={commands,handleInteraction,attach};
