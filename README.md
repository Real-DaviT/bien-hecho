# ¡Bien hecho! — Misión Cumplida y Misión Secreta

Dos juegos cooperativos de cartas, hechos para jugar entre amigos desde el celular o el computador:

- **Misión Cumplida** (1–4 jugadores): solitario, con bots o en sala con amigos.
- **Misión Secreta** (4–10 jugadores): roles ocultos (ingenieros vs saboteadores), robot de 4 piezas, revelación animada.

Es un sitio **estático** (HTML + CSS + JavaScript, sin compilar). Las salas en línea usan **Firebase** (Auth anónima + Firestore). Se publica con **Netlify** conectado a **GitHub**.

---

## 1. Probarlo en tu computador

Los módulos de JavaScript no funcionan abriendo el archivo con doble clic; hace falta un servidor local:

```bash
cd public
python3 -m http.server 5173      # o: npx serve public
# abre http://localhost:5173
```

Sin configurar Firebase ya funcionan el **solitario** y las **prácticas con bots**.
Para ver la interfaz de **salas** sin Firebase existe un modo demo (una sola pestaña, todo en memoria):
`http://localhost:5173/?demo=1`

Pruebas automáticas de la lógica y del protocolo de salas: `npm test` (necesita Node 18+).

---

## 2. Configurar Firebase (una sola vez)

1. Entra a <https://console.firebase.google.com> → **Agregar proyecto** (puedes desactivar Google Analytics).
2. **Compilación → Authentication → Comenzar → Método de acceso → Anónimo → Habilitar → Guardar.**
3. **Compilación → Firestore Database → Crear base de datos** → elige una región cercana → **Modo de producción**.
4. En Firestore, pestaña **Reglas**: borra lo que haya, pega el contenido de `firestore.rules` y pulsa **Publicar**.
5. **Configuración del proyecto (engranaje) → Tus apps → icono `</>` (Web)** → ponle un nombre → **Registrar app**.
   Copia el objeto `firebaseConfig` que te muestra.
6. Abre `public/js/firebase-config.js` y reemplaza los valores `PEGA_AQUI` por los tuyos.
   (Esta configuración no es secreta; quien protege los datos son las reglas del paso 4.)
7. Cuando ya tengas la dirección de Netlify (paso 4): **Authentication → Configuración → Dominios autorizados → Agregar dominio** y añade `tu-sitio.netlify.app` (y tu dominio propio, si usas uno). Sin esto el inicio de sesión anónimo falla en el sitio publicado.

**Opcional – limpieza automática:** cada documento guarda un campo `expireAt` (3 días). En Firestore → **TTL** puedes crear políticas sobre ese campo para los grupos de colecciones `rooms`, `members`, `private`, `secret`, `inbox` y `chat`, y así las salas viejas se borran solas.

---

## 3. Subir el proyecto a GitHub

Con la terminal, dentro de esta carpeta:

```bash
git init
git add .
git commit -m "¡Bien hecho! primera versión"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/bien-hecho.git   # crea antes el repositorio vacío en github.com
git push -u origin main
```

Sin terminal: en github.com crea el repositorio → **Add file → Upload files** → arrastra el contenido de la carpeta → **Commit changes**.

Recomendación: hazlo **privado** (Settings → General → Danger zone → Change visibility). El juego funciona igual.

---

## 4. Publicar en Netlify conectado a GitHub

1. En <https://app.netlify.com> → **Add new project → Import an existing project → GitHub** y autoriza el acceso.
2. Elige el repositorio `bien-hecho`.
3. Configuración de compilación (el archivo `netlify.toml` ya la trae, solo verifica):
   - **Build command:** vacío
   - **Publish directory:** `public`
4. **Deploy**. Cada vez que hagas *commit* en `main`, Netlify publica la nueva versión solo.
5. Vuelve al paso 2.7 de Firebase y autoriza el dominio que te asignó Netlify.

### Cuidar los créditos de Netlify

- Lo que consume créditos es sobre todo cada **deploy a producción** (15 créditos en los planes por créditos) y el tráfico del sitio. El juego en vivo viaja por Firebase, no por Netlify. Confirma las cifras de tu plan en *Usage & billing*.
- Mientras desarrollas, trabaja en una **rama** (`git checkout -b cambios`): los *deploy previews* y de rama son gratis. Cuando todo funcione, fusiona a `main` (un solo deploy a producción).
- Si haces muchos cambios seguidos en `main`: en Netlify → **Deploys → Stop auto publishing**, y publica manualmente cuando quieras.

### Flujo para hacer cambios rápido

Edita un archivo directamente en GitHub (icono del lápiz → *Commit changes*) o sube el archivo corregido que te pase Claude. Netlify lo publica en uno o dos minutos.

---

## 5. Cómo se juega en línea

1. Elige el juego → **Crear sala**. Comparte el **código** o el **enlace** (botón *Copiar enlace para invitar*).
2. Los amigos escriben su nombre y el código en la pantalla de inicio.
3. El anfitrión puede **añadir bots** (opcionales), elegir dificultad y empezar.
4. **Cerca o a distancia:** en la sala se elige "Cerca" o "A distancia (chat)".
   - *Cerca*: no aparece nada de comunicación (no ocupa espacio).
   - *A distancia*: aparece una pestaña 💬 en el borde; se abre con un toque o con la tecla **C**. Trae mensajes rápidos, texto libre, reacciones con emoji y un botón 📣 para avisar sobre un montón (Misión Cumplida) o una pieza (Misión Secreta). Todo es **en vivo**, no por turnos.
   - Quien juegue "cerca" también puede activarlo cuando quiera: menú ☰ → *Activar comunicación*, o tecla **C**.
5. Si alguien se desconecta puede volver a entrar con el mismo código desde el mismo navegador (la pantalla de inicio ofrece "Volver").

### Cómo funciona por dentro (y sus límites)

- **El navegador del anfitrión ejecuta el juego** (reparte cartas, valida jugadas, mueve bots). Los demás le envían sus acciones. Así no hace falta ningún servidor de pago.
- Las manos e identidades se guardan en documentos privados que **solo lee su dueño** (reglas de Firestore). Es seguro entre amigos; alguien con conocimientos técnicos podría intentar manipular su propio navegador, pero no puede leer las cartas de otros.
- **Si el anfitrión cierra la pestaña la partida se pausa**; al volver a entrar a la sala continúa donde iba.
- Plan gratuito de Firebase (Spark): hay límites diarios de lecturas y escrituras. Para partidas entre amigos sobra; si algún día se acercan al límite verás errores de cuota en la consola de Firebase.

---

## 6. Personalizar el contenido (sin tocar la lógica)

| Qué | Archivo |
| --- | --- |
| Las 54 misiones (texto + regla) | `public/js/data/missions.js` |
| Piezas del robot y qué iconos piden según jugadores | `public/js/data/robot.js` |
| Dificultades y nº de misiones, composición del mazo, nº de saboteadores, nombres de bots | `public/js/data/constants.js` |
| Colores, tamaños, animaciones | `public/css/styles.css` |
| Cartas, iconos, mascota "Bip", planos del robot (SVG) | `public/js/ui/art.js` |
| Reglas que se muestran en pantalla | `public/js/ui/rules.js` |

Estructura: `engine/` (reglas del juego, sin pantalla), `net/` (salas, Firebase, bots en el anfitrión), `ui/` (pantallas y animaciones), `tests/` (pruebas).

---

## 7. Decisiones de reglas que conviene revisar

Estas son interpretaciones mías de las reglas; cámbialas en `missions.js` / `ms.js` si no coinciden con tu juego físico:

- **Misiones "suman el doble / igual que"**: exigen que ambos colores estén en la mesa (si no, 0 = 0 se cumpliría siempre).
- **"Hay tres cartas de un color"**: exactamente tres. **Escalera de tres**: números consecutivos en cartas vecinas, sube o baja. **Alternas**: 1ª y 3ª, o 2ª y 4ª.
- **Misión Cumplida**: se pierde si hay que robar y el mazo está vacío, o si al jugador en turno no le sirve ninguna carta. Una misión nueva que entra no se evalúa hasta la siguiente jugada.
- **Misión Secreta**: las cartas **X** no pertenecen a ninguna pieza, así que arruinan la pieza donde caigan. Cuando una pieza falla, sus cartas se descartan boca arriba y la pieza se reinicia. Al revelar, todos ven **quién puso cartas** en la pieza (no cuál puso cuál). Los saboteadores se conocen entre sí por defecto (se puede cambiar en la sala).
- No incluí una carta "No vale" porque no aparece en el contenido del mazo que me diste.

---

## 8. Si algo falla

| Síntoma | Causa probable |
| --- | --- |
| "Falta configurar Firebase" | No pegaste la configuración en `public/js/firebase-config.js`. |
| `permission-denied` al crear o entrar a una sala | No publicaste `firestore.rules`, o la autenticación **Anónimo** no está habilitada. |
| `auth/unauthorized-domain` | Falta autorizar el dominio de Netlify en Authentication → Configuración → Dominios autorizados. |
| "Esa sala no existe o ya se cerró" | Código mal escrito, o el anfitrión salió de la sala. |
| La partida no avanza tras jugar un invitado | El anfitrión cerró o suspendió su pestaña (en celular, al bloquear la pantalla). Debe volver a abrir el juego. |
| Se ve la letra normal en vez de la del diseño | Las tipografías vienen de Google Fonts; sin internet se usan las del sistema. |


## Cambios recientes
- **Carta X (Misión Secreta):** no va al robot. En tu turno se la pones a otro jugador: pierde su siguiente turno y luego la X se descarta.
- **Misiones "dos cartas ... adyacentes":** exactamente dos de ese color y juntas (3 o 4 juntas no valen).
- **Misiones auto-cumplidas:** si una misión entra ya cumplida con la mesa, se resuelve sola; varias pueden cumplirse con la misma jugada.
- **Historial** de misiones cumplidas: botón 📜 en Misión Cumplida.
- **Velocidad online:** Firestore con detección automática de long-polling, conexión precalentada, crear/unirse en paralelo, solo se reescriben las manos que cambian, copia de respaldo aparte, bots más rápidos. En el menú (☰) se ve la latencia.

## ⚡ Modo turbo (Realtime Database) — recomendado para jugar en línea
Firestore pasa cada jugada por varios pasos (escribir, consultar, avisar). Realtime Database mantiene una conexión
abierta y reparte los cambios casi al instante. El juego usa Firestore por defecto y cambia a turbo cuando existe `databaseURL`.

1. En la consola de Firebase: **Compilación → Realtime Database → Crear base de datos**.
   Ubicación: **Estados Unidos (us-central1)**, la más cercana a Colombia. Empieza en **modo bloqueado**.
2. Pestaña **Reglas**: borra todo, pega el contenido de `database.rules.json` y pulsa **Publicar**.
3. Pestaña **Datos**: copia la URL de arriba (empieza con `https://` y termina en `firebasedatabase.app` o `firebaseio.com`).
4. En `public/js/firebase-config.js` agrega esta línea dentro de `firebaseConfig` (junto a `appId`):
   `databaseURL: 'LA_URL_QUE_COPIASTE',`
5. Sube el cambio a GitHub. Para volver a Firestore, borra esa línea.

Para medir: menú ☰ → **📶 Medir conexión** (ida y vuelta al servidor en milisegundos). Comparen con y sin turbo.


## Novedades (versión 3)

- **Misiones de líder / de pasante** (Misión Cumplida): se elige al empezar en solitario o en la sala (por defecto, líder). Solo cambia las misiones de color "dos cartas adyacentes / no adyacentes / alternas de color". La lógica está en `public/js/data/missions.js` (`evalMission(m, tops, strict)`); `strict = true` es líder.
- **🔍 Cartas**: botón en la mesa que muestra el contenido de cada montón y las cartas que aún no se ven. Archivo: `public/js/ui/pileview.js`.
- **Rachas** (solo solitario, una por dificultad): se guardan en el navegador de cada dispositivo (`public/js/ui/streaks.js`).
- **Modo oscuro**: automático según tu dispositivo, o manual con el botón de tema (inicio y menú ☰). Los colores están como variables al inicio de `public/css/styles.css`.
- **Instalar como app**: `manifest.webmanifest`, carpeta `icons/` y `sw.js`. En Android/Chrome aparece "Instalar como app"; en iPhone: Compartir → Añadir a pantalla de inicio.
