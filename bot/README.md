# ELYSTAN BOT

Código inicial de ELYSTAN para el servidor ELYSIAN.

## Incluye
- /ping y /ayuda.
- /limpiar (requiere Gestionar mensajes).
- Registro opcional de entradas, salidas, baneos, mensajes eliminados y actividad de voz.
- Bienvenidas y despedidas automáticas mediante canales configurados.
- Salas de voz temporales: al entrar al canal disparador crea una sala privada, mueve al miembro y elimina la sala cuando queda vacía.
- Detector básico de ráfagas de mensajes; ignora canales cuyo nombre incluya "spam" y solo avisa, no sanciona automáticamente.

## Requisitos
- Node.js 20 o superior.
- Una aplicación y un bot creados en Discord Developer Portal.
- Permisos e intents necesarios activados en el portal.

## Configuración
1. Copia `.env.example` a un archivo llamado `.env`.
2. Completa DISCORD_TOKEN, CLIENT_ID y GUILD_ID.
3. Para registros, completa LOG_CHANNEL_ID.
4. Para mensajes de bienvenida y despedida, completa WELCOME_CHANNEL_ID y GOODBYE_CHANNEL_ID.
5. Para salas temporales, crea un canal de voz que será el disparador y completa CREATE_VOICE_CHANNEL_ID. Opcionalmente indica una categoría con TEMP_VOICE_CATEGORY_ID para guardar allí las salas creadas.
6. Instala dependencias con `npm install`.
7. Inicia con `npm start`.

El bot necesita permisos para gestionar canales y mover miembros para crear y administrar las salas temporales. Dale acceso al canal disparador y a la categoría elegida. Los usuarios solo tendrán acceso a su propia sala por defecto; el propietario puede administrar el canal.

**Nunca subas el archivo .env ni compartas el token.** Si el token se filtra, regénéralo desde Discord Developer Portal.

Para que el bot permanezca en línea, debes ejecutarlo en un servicio de alojamiento compatible con Node.js. Añadirlo al servidor no lo mantiene encendido por sí solo.
