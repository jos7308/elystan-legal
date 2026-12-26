# ELYSIAN BOT 🩵

Bot de Discord para moderación, seguridad y herramientas de comunidad de ELYSIAN.

## Requisitos
- Node.js 20 o superior.
- Aplicación y bot creados en Discord Developer Portal.
- Intents: Server Members, Message Content y Guild Moderation.
- Permisos según las funciones: ver canales, enviar mensajes, administrar canales y roles, expulsar, banear, moderar miembros, gestionar mensajes y ver el registro de auditoría.

## Instalación y arranque
Desde la raíz del repositorio:
```bash
npm install
npm start
```
El `package.json` raíz inicia `bot/index.js`, así que el mismo comando sirve en el alojamiento si su carpeta de trabajo es la raíz del repositorio.

## Variables de entorno
Configura las variables en el panel de secretos del alojamiento. Nunca publiques el token.

| Variable | Uso |
| --- | --- |
| `DISCORD_TOKEN` | Token privado del bot. |
| `CLIENT_ID` | ID de la aplicación de Discord. |
| `GUILD_ID` | ID del servidor donde registrar comandos. |
| `CREATE_VOICE_CHANNEL_ID` | Canal generador de salas temporales. |
| `TEMP_VOICE_CATEGORY_ID` | Categoría de salas temporales. |
| `LOG_CHANNEL_ID` | Canal de registros alternativo. |
| `WELCOME_CHANNEL_ID` | Canal inicial de bienvenida opcional. |
| `GOODBYE_CHANNEL_ID` | Canal inicial de despedidas opcional. |

Los comandos se registran automáticamente al iniciar cuando `GUILD_ID` está configurado.

## Funciones
- **Salas temporales:** creación automática, panel, bloqueo, transferencia de corona, expulsión, cambio de nombre, límite y eliminación.
- **Bienvenidas y despedidas:** configuración de canales, mensajes, color e imagen de bienvenida.
- **Moderación:** advertencias, expulsiones, baneos, timeout, unban e historial.
- **Founder:** rol exclusivo, panel, cierre/apertura de canales y excepciones por rol.
- **Estadísticas:** miembros, personas, bots, usuarios en voz, roles, canales, categorías y tickets.
- **Tickets:** apertura privada, prevención de duplicados, reclamación por soporte y archivo al cerrar para conservar el historial.
- **Seguridad:** alertas anti-raid, filtro opcional de invitaciones y aviso básico de flood/spam; no aplica sanciones automáticas anti-raid.
- **Registros:** entradas, salidas, baneos, mensajes eliminados/editados, cambios de roles y actividad de voz.
- **Comunidad:** sugerencias con revisión del equipo, reportes privados, encuestas, anuncios de eventos y panel de roles autoasignables.
- **Niveles:** XP, consulta de nivel y ranking.

## Comandos principales
- `/ayuda`, `/ping`, `/panel-sala`
- `/bienvenida`, `/despedida`, `/registros`
- `/advertir`, `/expulsar`, `/banear`, `/silenciar`, `/unban`, `/historial`
- `/founder-rol`, `/panel-founder`, `/cerrarcanal`, `/abrircanal`, `/permitirrol`, `/quitarrol`, `/stats`
- `/tickets`, `/autorol`, `/anti-raid`, `/filtro-invites`, `/configuracion`
- `/sugerencias-config`, `/sugerir`, `/reportes-config`, `/reportar`
- `/encuesta`, `/evento-anuncio`, `/roles-panel`, `/rol-temporal`
- `/nivel`, `/top`, `/respaldo`

## Persistencia
La configuración y los datos se guardan en archivos JSON dentro de `bot`: `welcome-settings.json`, `admin-settings.json`, `extra-settings.json`, `levels.json` y `community-settings.json`.

El alojamiento debe conservar estos archivos entre reinicios. Si su sistema de archivos es temporal o se reemplaza al desplegar, los ajustes, niveles e historial pueden perderse. Para una instalación permanente se recomienda almacenamiento persistente o una base de datos.

## Seguridad
- No compartas `DISCORD_TOKEN` ni lo incluyas en GitHub.
- Usa el mínimo de permisos necesario.
- Mantén el rol del bot por encima de los roles que administra y por debajo de Founder/administradores.
- Configura el canal de reportes con un rol de soporte de confianza.
- Prueba primero en un canal de prueba.
- El código debe desplegarse y probarse en Discord; estar en GitHub no significa que ya esté activo.
