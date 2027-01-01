# Registro de Cambios (Changelog) - Game Scoreboard

Todos los cambios importantes de este Add-on para Home Assistant se documentan en este archivo.

## [1.8.7] - 2027-01-01
### 🎬 Envío de Correos Personalizados con Adjuntos (Wrapped / MP4)
- **Nuevo endpoint `POST /api/settings/email/send-custom`:** Permite enviar correos HTML personalizados con archivos adjuntos (por ejemplo videos Wrapped `.mp4` de hasta 24 MB) reutilizando las credenciales SMTP configuradas en el add-on.
- **Soporte MIME `mixed` + `related`:** `send_mime_message()` ahora combina imágenes inline y adjuntos binarios descargables en el mismo correo, con timeout ampliado (90 s) para subidas de video y registro automático en `email_logs`.

---

## [1.8.6] - 2026-12-25
### ✏️ Edición de Sesiones Activas, Selección por Partida y Auto-Guardado en Vivo
- **Editar sesión activa:** Nuevo botón **✏️ Editar Sesión** para cambiar título, notas y agregar/quitar jugadores participantes en una sesión en curso (`PUT /api/sessions/{session_id}`).
- **Selección rápida de jugadores por sesión y partida:** Botones **Todos / Ninguno** al crear o editar sesiones y botón **Última partida** al registrar partidas, preseleccionando automáticamente a los jugadores de la última partida cuando la sesión tiene más de 4 participantes.
- **Auto-guardado continuo de partidas y carreras activas:** Nueva tabla `active_match_drafts` y endpoints `GET/PUT/DELETE /api/sessions/{session_id}/active-match` con respaldo en `localStorage` y `keepalive` al cerrar la pestaña, además de banner para **▶️ Continuar Partida** o **🗑️ Descartar** exactamente donde se quedó.

---

## [1.8.5] - 2026-12-24
### ⚖️ Soporte Completo de Empates en Rankings, Métricas y Correos
- **Ranking de competencia estándar (`1, 1, 3...`):** Al guardar o actualizar partidas (carreras y tablero), los empates en puntos ahora conservan la misma `rank_position` en lugar de asignar 1º y 2º arbitrariamente.
- **Standings, métricas y correos consistentes:** Las tablas de sesión (`standings.rank`), medallas del podio y tabla de resultados en correos, el contador entero de victorias (`wins`) en `rating_engine` y el detalle de partidas reflejan empates de forma justa.
- **Reparación automática en arranque:** `init_db()` recalcula y corrige los `rank_position` históricos en partidas de carreras / Mario Kart al iniciar el add-on.

---

## [1.8.4] - 2026-12-14
### 🧭 Flujo en 2 Pasos para Mario Party (Configurar → Capturar Marcador y Eventos)
- **Paso 1 (Configuración):** Se selecciona tipo de partida, tablero, reglas, participantes y personajes.
- **Paso 2 (`🏁 Capturar Marcador Final →`):** Pantalla dedicada para capturar **⭐ Estrellas**, **🪙 Monedas** (con auto-ranking) y los **⚡ Eventos Destacados** (robos de estrellas/monedas, Bowser, Chance Time y otras pérdidas).

---

## [1.8.3] - 2026-12-14
### 🏁 Marcador Final Directo y Eventos Destacados en Mario Party
- **Registro rápido por marcador final:** Al registrar una partida de Mario Party, ahora se muestra directamente la tabla de **⭐ Estrellas**, **🪙 Monedas** y **Personaje** con auto-ranking automático, dejando el modo turno a turno como opción secundaria.
- **Eventos Destacados (Robos, Bowser, Chance Time):** Se añadió un constructor rápido para registrar quién le robó estrellas o monedas a quién y quién perdió estrellas en Bowser, Chance Time u otros eventos, con resumen en las tarjetas de partida y en las analíticas del tablero.

---

## [1.8.2] - 2026-12-14
### 🔑 Puertas Cerradas con Llave Esqueleto y Más Rutas en los 12 Tableros
- **Más bifurcaciones y atajos:** Se añadieron rutas secundarias y atajos adicionales en todos los tableros de *Superstars* y *Jamboree*.
- **Puertas cerradas (`🔒`) y Llave Esqueleto (`🔑`):** Los atajos con puerta aparecen bloqueados (`🔒`) en rojo y solo se habilitan (`🔓`) automáticamente en el buscador de rutas cuando el jugador tiene una **Llave Esqueleto** en su mochila, consumiéndola al elegir ese camino.

---

## [1.8.1] - 2026-12-14
### 🗺️ Mapas con Formas Reales, Flechas de Dirección, Fondo Real y Calibrador de Casillas
- **Topologías y Terrenos Reales para los 12 Tableros:** Cada tablero de *Superstars* y *Jamboree* ahora tiene su silueta, zonas y rutas características (2 islas y puentes en *Yoshi*, octágono y Rayo Bowser en *Estación Espacial*, pista F1 en *Circuito de Dados*, 3 plantas en *Galerías Arcoíris*, mansión/cementerio en *Tierra del Terror*, foso de lava en *Fortaleza Bowser*, etc.).
- **Flechas direccionales, tooltips y leyenda:** Cada conexión muestra flechas de dirección para distinguir al instante el sentido de avance, etiqueta `INICIO` y leyenda compacta al pie del mapa.
- **Imagen Real de Fondo + Calibrador Visual (`🖼️ Fondo Real` / `🛠️ Ajustar Casillas`):** Sube una imagen real de cualquier tablero (persistida en `/data/board_maps`) y arrastra las casillas del grafo encima para alinearlas con precisión.

---

## [1.8.0] - 2026-12-14
### 🗺️ Mapa Inteligente Interactivo con Grafo de Casillas (12 Tableros)
- **Motor de Grafo Interactivo (`board_maps.js`):** Mapa SVG interactivo para los **5 tableros de Mario Party Superstars** y los **7 tableros de Super Mario Party Jamboree**, con fichas en vivo usando el retrato de cada personaje, marcador de **⭐ Estrella actual** y puntos de referencia (`🛍️ Tienda`, `🏦 Banco`, `👻 Boo`).
- **Auto-detección al tirar el dado:** Al ingresar la tirada de dado, el mapa calcula los caminos exactos a `K` casillas, resalta la ruta, mueve la ficha automáticamente (o ilumina bifurcaciones para elegir camino en 1 clic), selecciona la casilla final y detecta si pasó por **Estrella, Tienda, Banco o Boo** con accesos directos de 1 toque.
- **Control manual y persistencia:** Botones **📍 Mover Ficha** (para Tubería Dorada / Teletransporte) y **⭐ Mover Estrella** (para reubicar la estrella tras comprarla), guardando las posiciones en la partida.
- **Casillas reales vs Eventos de paso:** Boo, Tienda y Estrella ahora son exclusivamente **Eventos de Paso** (Etapa 4), dejando en Etapa 5 únicamente las casillas reales donde termina el turno (Azul, Roja, Suerte, Mala Suerte, Evento `?`, Objeto, VS, Bowser, Banco y Chance Time).

---

## [1.7.2] - 2026-12-14
### 🕹️ Selector de Minijuegos, Casilla VS con Pozo Automático y Ruleta de Bowser
- **Selector interactivo de Minijuegos (Superstars y Jamboree):** Catálogos filtrados por tipo (`FFA`, `2v2`, `1v3`, `Duelo`, `Batalla`, `Jefe/Aliado`), buscador instantáneo sin acentos, marca de repetidos (`✓`), botón **🎲 Al Azar** y top de **🕹️ Minijuegos Más Jugados** en analíticas de tablero.
- **Casilla VS (`⚔️ VS / Duelo`):** Dispara automáticamente el panel de Minijuego VS adicional con buscador de minijuego, apuesta por jugador (`5–30🪙`), cálculo de Pozo Total, selector de posiciones (`1º–4º`) y reparto automático de monedas netas a todos los jugadores.
- **Casilla de Bowser (`🐢 Bowser`):** Ruleta con evaluación automática del estado actual de monedas y estrellas: Quitar monedas, Mitad de monedas, Quitar 1 Estrella (con detección automática si tiene `0⭐`), **Revolución de Bowser** (reparte monedas en partes iguales entre todos), Todos pierden, Caridad y **🔥 Minijuego de Bowser** con selector de minijuego, castigo y marcado de perdedores.

---

## [1.7.1] - 2026-12-14
### 🎒 Mochila Automática de Objetos, Tiendas con Precios Oficiales y Turnos en 2 Toques
- **Inventario en vivo por jugador (0–3 objetos):** El sistema rastrea automáticamente los objetos ganados, comprados, robados y consumidos. Si la mochila está vacía, el turno arranca directo en el Dado; si tiene objetos, Etapa 1 muestra solo los objetos que posee.
- **Efectos contextuales según el objeto:** Etapa 2 muestra únicamente las acciones relevantes para el objeto usado (Tubería Dorada, Campana de Boo, Dado Maldito con retratos de rivales, Cofre Saqueador leyendo mochilas reales de los rivales, Boleto de Tienda / Bolsa).
- **Tienda automática con costos oficiales:** Catálogos con precios reales diferenciados para **Mario Party Superstars** y **Super Mario Party Jamboree**; comprar un objeto en 1 clic descuenta monedas y lo guarda en la mochila.
- **Cierre rápido en 2 toques:** Tras elegir el dado en Etapa 3, botones rápidos (`🔵 Azul · Fin →`, `🔴 Roja · Fin →`, `🟢 Suerte · Fin →`) completan turnos normales al instante.

---

## [1.7.0] - 2026-12-14
### 🎲 Captura Guiada en 5 Etapas (1 Personaje a la Vez), Orden Drag & Drop y Limpieza de Catálogo
- **Orden de turno por Drag & Drop:** Al configurar una partida de Mario Party puedes arrastrar a los jugadores (o usar `↑`/`↓` y **🎲 Sortear Orden**) para definir exactamente quién tira 1º, 2º, 3º y 4º.
- **Un solo personaje a la vez con retrato oficial:** La captura turno a turno se enfoca en el personaje activo con su retrato, marcador en vivo y detección automática de **☠️ Dado Maldito** heredado de un turno previo.
- **Flujo secuencial en 5 etapas + Minijuego:** `1. Objeto usado` → `2. Efecto del objeto` (con atajos de Tubería Dorada, Campana de Boo con descuento automático al rival, Dado Maldito, Tienda) → `3. Dado dinámico` (Normal, Maldito 1–3, Champiñón +5, Doble Dado con bono de pares, Triple Dado, Personalizado) → `4. Eventos intermedios múltiples` (Banco, Tienda, Compra de Estrella, Boo, Bloque Oculto, Aliado Jamboree) → `5. Casilla final` (con toggle de últimos 5 turnos ±6🪙) → pantalla dedicada de **🕹️ Minijuego de Fin de Turno**.
- **Persistencia estructurada (`turn_stages_json`) e Inspector mejorado:** El modal **📜 Turno a Turno** muestra retratos de personajes y el desglose completo por etapas.
- **Limpieza de juegos precargados:** Se eliminaron **EA Sports FC / FIFA** y **Halo Infinite** del catálogo por defecto (con limpieza automática en bases existentes).

---

## [1.6.0] - 2026-12-14
### ⭐ Mario Party Superstars, Super Mario Party Jamboree y Captura Turno a Turno
- **Arquitectura multi-juego extensible (`game_mode`):** Los videojuegos ahora soportan motores `standard`, `racing` y `board_turn` desde el catálogo y el formulario de creación, con accesos directos a **🏆 Leaderboard** y **🚀 Nueva Sesión** en cada tarjeta.
- **Nuevos juegos precargados:** Se añadieron **Mario Party Superstars** (5 tableros y 10 personajes) y **Super Mario Party Jamboree** (7 tableros, 22 personajes, reglas Party/Pro y Aliados Jamboree) con migración automática en bases existentes.
- **Captura Turno a Turno (`match_turns` & `match_turn_events`):** Control completo por turno y por jugador: dado (`1–10` o doble/triple), tipo de casilla (Azul, Roja, Suerte, Mala Suerte, Evento, Objeto, VS, Bowser, Banco, Boo, Tienda, Estrella), delta de monedas y estrellas, objetos usados/obtenidos/perdidos, compra/robo/pérdida de estrellas, bloques ocultos, Aliados Jamboree, minijuego de fin de turno y Estrellas Extra (Bonus Stars).
- **Leaderboard y Analíticas dedicadas de Mario Party:** Tabla propia ordenada por Rating MP (Elo Bradley-Terry basado en Estrellas→Monedas, eficiencia de estrellas y victorias), junto con dominio por tablero, telemetría de dados/casillas/objetos y modal inspector **📜 Turno a Turno** con gráfica de evolución de estrellas.

---

## [1.5.2] - 2026-12-13
### 🛠️ Fix de Generación de Gráficas en Contenedor Docker (Pillow + Fuentes)
- **Dependencia `pillow>=10.4.0` añadida a `requirements.txt`:** Soluciona la ausencia de `PIL` en el contenedor Alpine de Home Assistant que impedía generar e incrustar las gráficas PNG de los correos.
- **Fuentes TrueType (`ttf-dejavu`) y librerías gráficas en `Dockerfile`:** Se añadieron `jpeg`, `zlib`, `freetype` y `ttf-dejavu` para renderizar gráficas nítidas con tipografía clara dentro de los correos.

---

## [1.5.1] - 2026-12-13
### 📈 Gráfica de Lugares vs Carreras Directo en Cada Partida del Correo
- **Reemplazo de lista de chips de carreras por gráfica:** Dentro de cada tarjeta de partida en el correo de sesión, se reemplazó la lista extensa de chips (`C1..C48`) por la gráfica embebida de **Lugares vs Carreras** de esa partida.
- **Sin duplicación:** La sección de gráficas de la sesión mantiene la **Evolución de Puntos Acumulados** mientras cada partida muestra su propio plot de posiciones.

---

## [1.5.0] - 2026-12-13
### 📧 Correos de Sesión con Elo, Gráficas y Tarjeta de Jugador Personalizada
- **Skill Elo y Leaderboard Rating en correos de sesión:** La tabla de resultados y el podio ahora muestran el **Rating Global**, **Skill Elo** y el delta (`+/-`) obtenido tras la sesión.
- **Gráficas embebidas de la sesión:** Se generan e incrustan automáticamente las gráficas de **Lugares vs Carreras** (eje invertido 1º arriba a 12º abajo con zona de podio) y **Evolución de Puntos Acumulados**.
- **Tarjeta de Jugador personalizada por destinatario:** Cada participante recibe su propia **Tarjeta de Jugador** con avatar, rango global, Rating, Skill Elo, PPR, desglose de los 3 pilares, logros, títulos exclusivos y sus mejores pistas.
- **Botón "Reenviar Mail" en sesiones:** Nuevo endpoint `POST /api/sessions/{session_id}/resend-email` y botón **📧 Reenviar Mail** tanto en el detalle de cada sesión como en las tarjetas de sesiones finalizadas.

---

## [1.4.3] - 2026-12-12
### 🏁 Soporte para Maratón de 96 Carreras en Mario Kart 8 Deluxe
- **Opción de `96 carreras` en carreras VS (`Torneo / Copa Completa`):** Ahora es posible configurar y capturar torneos completos de las 96 pistas del juego base + Pase de Pistas Extras.
- **Migración automática de reglas en DB existente:** `init_db()` detecta y sincroniza nuevas opciones en `rule_settings` automáticamente al iniciar sin perder datos previos.
- **Documentación del Rating actualizada:** Se incluyó la referencia de peso relativo para `96 carreras` (`9.80`, `4.90×` vs 4 carreras).

---

## [1.4.2] - 2026-12-08
### 🔍 Búsqueda Sin Acentos y Descarte Automático en Modo Aleatorio
- **Búsqueda insensible a acentos (`normalizeSearchText`):** Todos los buscadores de pistas/copas (Selector de Pistas en Modo Captura, buscador de TILE 06 y Spotlight `⌘K`) ahora tratan igual `a`/`á`, `e`/`é`, `i`/`í`, `o`/`ó`, `u`/`ú` y `n`/`ñ`.
- **Descarte automático de pistas en Modo Aleatorio:** Cuando una partida se juega con pistas en modo **`Aleatorio`**, las pistas ya registradas en otras carreras de esa partida se ocultan automáticamente del selector para acelerar la búsqueda (mostrando cuántas pistas ya salieron y cuántas siguen disponibles).

---

## [1.4.1] - 2026-12-08
### 🏆 Dominio de Pistas Agrupado por Copa (TILE 06)
- **Vista `Por Copa` por defecto en TILE 06** (con toggle `Por Copa | Lista`): agrupa automáticamente las pistas en el orden oficial de las 24 copas de Mario Kart 8 Deluxe.
- **Cabeceras de Copa colapsables** mostrando emblema oficial, conteo de pistas/carreras y el **👑 Rey de la Copa** (mejor promedio de puntos acumulado en esa copa).

---

## [1.4.0] - 2026-12-07
### 👑 Títulos Exclusivos Arrebatables y Sistema de Logros (19)
- **8 Títulos Exclusivos Arrebatables (`GET /api/stats/titles`):** Badges únicos de **1 solo poseedor a la vez** que cambian de manos automáticamente cuando otro piloto supera la marca o gana la siguiente copa: *👑 Líder Supremo*, *⚡ El Más Rápido*, *🥊 Campeón Vigente*, *🔥 Racha Legendaria*, *🦅 Rey de la Remontada*, *🏰 Conquistador de Pistas*, *🛡️ Incombustible* y *🎭 El Más Fiel* (mostrando marca defendida y retador `#2`).
- **19 Logros Permanentes en 5 Categorías:** Trofeos con rarezas (`Común`, `Raro`, `Épico`, `Legendario`) y barras de progreso en los bloqueados, calculados dinámicamente desde la base de datos actual.
- **Integración Total en UI:** Tira de **👑 Títulos Exclusivos en Disputa** en el Dashboard, pills dorados + resumen de logros en las tarjetas de `3 JUGADORES`, y **Vitrina de Logros** filtrable (`Todos | Desbloqueados | Por lograr`) dentro del perfil de cada piloto.

---

## [1.3.3] - 2026-12-07
### 🏁 Mejores Pistas en Tarjetas y Perfil de Jugadores
- **Tarjetas en `3 JUGADORES`:** Cada jugador ahora muestra sus **Top 3 Mejores Pistas** (miniatura, puntos promedio y posición promedio) junto a un acceso directo **`📊 Perfil`** para abrir su desglose del Rating.
- **Modal de Perfil de Piloto (`#modal-player-profile`):** Nueva sección **`🗺️ Mejores Pistas del Piloto`** (Top 5) con miniatura, carreras, victorias, posición promedio y `pts/c`, clickeable para saltar al desglose de cada pista.

---

## [1.3.2] - 2026-12-07
### 🗺️ Desglose Completo por Pista (TILE 06)
- **Buscador rápido y vista Rey vs Sufre en TILE 06:** Filtra pistas/copas al instante y muestra al Rey de la Pista junto a quien peor promedia (`💀 Sufre`).
- **Modal de Desglose por Pista (`#modal-track-detail`):** Al hacer click en cualquier pista se muestra:
  - **Tarjetas destacadas:** `👑 Rey de la Pista`, `💀 Quien Más Sufre` y `🏁 Veces Corrida`.
  - **Gráfica horizontal comparativa (Chart.js):** Puntos promedio (`0–15`) de todos los pilotos en esa pista.
  - **Tabla completa por piloto:** Carreras, `1º (Win%)`, `Top 3`, posición promedio, `Mejor / Peor` lugar y puntos promedio.
  - **Historial de carreras en esa pista** con enlace directo a la evolución de cada copa.

---

## [1.3.1] - 2026-12-07
### 📊 Detalle y Evolución de Copas Carrera a Carrera
- **Modal de Evolución de Copa (`GET /api/stats/match/{match_id}`):** Al dar click en cualquier copa (desde *Partidas Recientes* en el Dashboard, *Últimas Copas* en el Perfil de Piloto o desde *Sesiones → 📊 Evolución*) se abre un análisis interactivo con:
  - **Tabla resumen de la copa:** Puntos, PPR, posición promedio, 1º lugares, Top 3 y mejor racha de 1º lugar.
  - **Gráfica de Lugar por Carrera:** Eje Y invertido (`1º` arriba a `12º` abajo) con pista y copa en el tooltip.
  - **Gráfica de Puntaje Acumulado:** Evolución carrera a carrera con indicador de cambios de líder.
  - **Desglose carrera por carrera** con miniatura de cada pista y resultados.

---

## [1.3.0] - 2026-12-07
### 🏅 Nuevo Leaderboard Rating, Perfil de Piloto y Página +Info
- **Leaderboard Rating Normalizado (0–100):** Reemplaza el ranking por volumen acumulado con una métrica justa que combina **Velocidad en Pista (55% · PPR/15)**, **Skill vs Rivales (35% · Skill Elo)** y **Victorias Ponderadas por duración de copa (10% · √carreras)**, con regla de calificación (`≥3 copas` y `≥30 carreras`).
- **Tabla de Estado Actual:** Nueva tabla con columnas `#`, `Estado` (`✓` / `⏳`), `Piloto`, `Rating`, `Skill Elo`, `Pts/Carrera`, `Dominio H2H`, `Win % (Pond.)` y `Carreras`, separando visualmente a los pilotos en calificación.
- **Evolución del Rating a través del tiempo:** Nueva vista principal en la gráfica del dashboard (`Rating | Acumulado | Por Partida`) para seguir la trayectoria del Rating de cada jugador tras cada copa.
- **Perfil Personal y Desglose del Rating:** Haz click en cualquier piloto del leaderboard o podio para abrir su modal con estadísticas personales, barras de desglose de los 3 pilares, curva personal de Rating, historial cara a cara (H2H) y últimas copas (`GET /api/stats/player/{player_id}`).
- **Nueva Página `7 +INFO`:** Documentación visual integrada explicando cómo funciona el Leaderboard Rating, los pesos por duración de copa y las reglas de calificación.

---

## [1.2.0] - 2026-11-24
### 🖥️ Rediseño Omarchy UI (Quickshell + Hyprland Tiling WM + TUI)
- **4 Superficies Core de Omarchy Shell:**
  - **Quickshell Top Status Bar (`om-topbar`):** Barra superior compacta con lanzador `[🎮 SCOREBOARD // OMARCHY]`, pestañas numeradas `[1:DASH]` a `[6:BACKUP]`, reloj en tiempo real (`HH:MM:SS`), selector de tema `[🎨 TEMA ▾]` y botón directo **`[🏁 +PARTIDA RÁPIDA]`** para abrir el Modo Captura de la sesión activa desde cualquier pantalla.
  - **Hyprland Tiled Windows (`om-tile`):** Paneles con barras de título TUI/URI (`[01] scoreboard://telemetry/overview-kpis`, `[02] scoreboard://charts/timeline-evolution`, `[04] scoreboard://ranking/global-leaderboard`, `[06] scoreboard://analytics/track-dominance`) y bordes reactivos al foco (`1px solid var(--om-focus)`).
  - **Motor de Temas Dinámicos Omarchy:** Soporte instantáneo y persistente para **Tokyo Night**, **Catppuccin Mocha**, **Gruvbox Dark** y **Obsidian Cyan** (tecla `t` o menú desplegable).
  - **Spotlight Command Palette (`⌘K` o `/`) y Barra Inferior de Atajos:** Navegación rápida por teclado (`1-6` pestañas, `n` nueva partida rápida, `t` rotar tema, `/` o `⌘K` paleta de comandos, `Esc` cerrar) manteniendo botones táctiles grandes para elegir personajes, pistas y lugares durante una sesión.

---

## [1.1.3] - 2026-11-24
### 🗺️ Selector Completo de Pistas y Copas
- **Nuevo menú selector de pistas en ventana emergente:** muestra las **96 pistas + 8 escenarios de batalla de un golpe**, agrupadas con **separadores por copa** (emblema, nombre y miniaturas oficiales).
  - Barra de acceso rápido con los emblemas de las 24 copas para saltar directo a cualquier copa.
  - Buscador para filtrar pistas o copas.
  - Toca una pista para elegirla, o usa **"Cargar las 4 pistas de esta Copa"** para llenar automáticamente la carrera actual y las 3 siguientes.
  - El Modo Captura queda compacto: solo muestra la pista actual y el botón **🗺️ Elegir Pista**.
- **Selección de Copa en la configuración de la partida** ahora abre el mismo catálogo visual en lugar de un dropdown.
- **Selector de personaje compacto:** cada jugador muestra un botón con su personaje actual; al tocarlo se abre una ventana con los 48 iconos para elegir rápido sin agrandar la pantalla.

---

## [1.1.2] - 2026-11-24
### 🎨 Mejoras de UX / Selección Rápida
- **Selector Directo de Personajes con Iconos (Sin Dropdown):**
  - Se reemplazó la lista desplegable (`<select>`) de personajes por una **cuadrícula visual directa de iconos oficiales** de Mario Kart 8 Deluxe para selección rápida a un solo toque.
  - Pre-selección inteligente del último personaje utilizado por cada jugador en la sesión actual.

---

## [1.1.1] - 2026-11-24
### ✨ Novedades
- **Iconos Oficiales de Mario Kart 8 Deluxe:**
  - Descarga e integración local de los **48 iconos de personajes** oficiales, **24 emblemas de copas** y **104 iconos de pistas** (96 circuitos de carrera + 8 escenarios de batalla).
  - Selector visual de personajes con su icono oficial al configurar o capturar una partida.
  - Botones de Copas y Pistas en el **Modo Captura** ilustrados con sus emblemas y miniaturas oficiales de pista.
  - Visualización de iconos de personajes, copas y pistas en el **Dashboard** (Personaje Más Ganador, Dominio por Pista y Copa) y en el **Historial de Sesiones**.
- **Changelog Visible en Home Assistant y en la Web:**
  - Archivo `CHANGELOG.md` integrado nativamente con el panel del Supervisor de Home Assistant.
  - Nuevo visor de **Novedades / Changelog** dentro de la interfaz web al hacer clic en la insignia de versión (`v1.1.1`) en la barra superior.

---

## [1.1.0] - 2026-11-24
### 🚀 Cambios Mayores
- **Parámetros Dinámicos por Tipo de Partida:**
  - Los selectores de reglas cambian automáticamente según el tipo de partida elegido (`Copa Grand Prix (4 Carreras)`, `Torneo / Copa Completa`, `Carrera Individual`, `Batalla de Globos`, `Patrulla Piraña`, `Batalla de Monedas`).
- **Modo Captura Rápida (Carrera por Carrera):**
  - Nuevo flujo interactivo tras definir la partida para capturar cada carrera en tiempo real.
  - Pre-asignación automática de las 4 pistas cuando se juega una **Copa Definida / Grand Prix** o secuencia automática cuando se juega **En orden**.
  - Selector rápido con buscador y botón `🎲 Al Azar` para partidas con pistas aleatorias.
  - Botonera táctil de acceso rápido (`1º` al `12º`) por jugador con cálculo automático de puntos (`15, 12, 10, 9... 1`) y marcador acumulado en vivo.
- **Pantalla de Fin de Partida y Burndown:**
  - Resumen al terminar la partida con podio, **Gráfica de Burndown de la Copa** (evolución carrera a carrera) y botones directos para **Crear Nueva Partida** o **Cerrar / Finalizar Sesión**.
- **Estadísticas por Pista y por Clase:**
  - Almacenamiento individual de cada carrera en base de datos (`match_races` y `match_race_scores`).
  - Nueva sección en el Dashboard con **Desempeño por Clase (`150cc`, `200cc`, `Carrera espejo`)** y **Dominio por Pista y Copa** (Rey de la Pista y filtro por jugador).

---

## [1.0.14] - 2026-11-23 (Primera Versión Estable)
### ✨ Novedades
- **Control de Carreras Disputadas 🏁:**
  - Conteo de carreras por jugador, por sesión, acumuladas en el mes y totales históricas.
  - Nuevas columnas de carreras en el Leaderboard del Dashboard, en el detalle de sesión y en los reportes por correo (sesión y mensual).

---

## [1.0.13] - 2026-11-23
### ✨ Novedades
- **Resumen Mensual de Mario Kart y Gráficas vs Tiempo:**
  - Nueva plantilla de correo mensual con gráfica de evolución temporal incrustada.
  - Gráfica interactiva Chart.js en el Dashboard (modo acumulativo y por partida) y tarjetas de Récord en una Partida, Personaje Más Ganador y Mejor Win Rate.

---

## [1.0.11 - 1.0.12] - 2026-11-23
### 🎨 Mejoras Visuales
- Banner personalizado de Mario Kart 8 optimizado para clientes de correo de alta densidad (Retina/High-DPI).
- Rediseño visual de las tarjetas de historial de partidas en los correos con chips de reglas y tablas estilizadas.

---

## [1.0.0 - 1.0.10] - 2026-11-22
### 🎉 Lanzamiento Inicial
- Scoreboard multi-juego nativo para Home Assistant con soporte de Ingress.
- Gestión de perfiles de jugadores con avatares, colores y correo electrónico.
- Configuración SMTP, consola de depuración, logs de envíos, automatizaciones programables y respaldos completos en ZIP.
