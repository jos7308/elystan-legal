# ELYSTAN BOT

Código inicial de ELYSTAN para el servidor ELYSIAN.

## Incluye
- /ping y /ayuda.
- /limpiar (requiere Gestionar mensajes).
- Registro opcional de entradas, salidas, baneos, mensajes eliminados y actividad de voz.
- Detector básico de ráfagas de mensajes; ignora canales cuyo nombre incluya "spam" y solo avisa, no sanciona automáticamente.

## Requisitos
- Node.js 20 o superior.
- Una aplicación y un bot creados en Discord Developer Portal.
- Permisos e intents necesarios activados en el portal.

## Configuración
1. Copia `.env.example` a un archivo llamado `.env`.
2. Completa DISCORD_TOKEN, CLIENT_ID, GUILD_ID y, si deseas registros, LOG_CHANNEL_ID.
3. Instala dependencias con `npm install`.
4. Inicia con `npm start`.

**Nunca subas el archivo .env ni compartas el token.** Si el token se filtra, regénéralo desde Discord Developer Portal.

Para que el bot permanezca en línea, debes ejecutarlo en un servicio de alojamiento compatible con Node.js. Añadirlo al servidor no lo mantiene encendido por sí solo.
