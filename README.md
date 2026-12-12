# La Encuesta Manda

Juego de encuestas con dos equipos. La botonera física indica quién pulsó primero y el anfitrión asigna el turno desde el celular.

## Desplegar en Render desde GitHub

1. Descomprime el ZIP y sube el contenido de la carpeta del proyecto a la raíz de un repositorio en GitHub. Incluye `render.yaml` y `package-lock.json`.
2. En Render selecciona **New → Blueprint**, conecta ese repositorio y aplica el Blueprint. La configuración crea un Web Service Node en el plan gratuito y genera `HOST_PASSWORD`.
3. Abre el servicio en Render y copia `HOST_PASSWORD` desde **Environment**. Guarda la clave para el anfitrión.
4. Abre la URL del servicio en la laptop para proyectar el tablero. En el celular abre esa misma URL con `/anfitrion` al final e ingresa la clave.

Si prefieres crear el servicio manualmente, usa **Web Service**, runtime **Node**, build `npm ci`, inicio `npm start` y health check `/health`. Define `HOST_PASSWORD` con una clave alfanumérica larga de al menos 12 caracteres. El servidor usa el puerto asignado mediante `PORT`.

[Guía de Render sobre Blueprints](https://render.com/docs/infrastructure-as-code) · [Despliegue de Node en Render](https://render.com/docs/deploy-node-express-app)

## Jugar

- La laptop abre **/** y pulsa **Pantalla completa**. El panel privado está en **/anfitrion**.
- Al encenderse la luz de la botonera, el anfitrión pulsa **Dar turno a A** o **Dar turno a B**. Puede corregir la selección antes de registrar la primera respuesta o error.
- Al tocar una respuesta se muestra en la tele. Usa **Marcar error** cuando la respuesta no esté en el tablero.
- Tras el tercer error, toca la respuesta acertada por el equipo que roba o pulsa **Robo fallido**. Si acierta, el valor del acierto también se suma al total que gana ese equipo.
- Tras adjudicar la ronda puedes revelar las respuestas pendientes sin cambiar el marcador. Pulsa **Siguiente ronda** cuando quieras continuar.
- El tablero consulta el estado aproximadamente cada 650 ms y se recupera automáticamente al volver la conexión.

## Preguntas y estado de la partida

El archivo `preguntas.txt` trae cinco rondas de prueba. Cada bloque comienza con una pregunta y tiene de una a ocho líneas con el formato `Respuesta | puntos`. Deja una línea vacía entre los bloques.

Puedes cargar, editar y guardar un TXT desde el celular. Para que tu banco sea el predeterminado tras un reinicio, reemplaza `preguntas.txt` en el repositorio y vuelve a desplegar.

Esta versión comparte una partida por servicio. Usa una sola instancia de Render. El marcador y las preguntas aplicadas desde el panel se guardan en memoria y vuelven al estado inicial cuando se reinicia el servicio. Guarda tu banco como TXT antes de cerrar si deseas reutilizarlo.

## Probar en Windows

Con Node.js 22 instalado, desde la carpeta del proyecto en PowerShell:

```powershell
$env:HOST_PASSWORD = 'cambia-esta-clave-local'
npm.cmd ci
npm.cmd start
```

Abre `http://localhost:3000/` y `http://localhost:3000/anfitrion` en dos pestañas. Ejecuta `npm.cmd test` para comprobar el flujo de partida y la separación entre las vistas.
