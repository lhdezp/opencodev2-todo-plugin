# opencodev2-todo-plugin

[English](README.md) · Español

Una lista de tareas compacta y colapsable para la TUI de OpenCode v2. Refleja la
llamada `todowrite` más reciente de la sesión actual sobre el prompt, con **costo
cero de contexto para el modelo**: es un plugin exclusivo de la TUI, por lo que
nunca agrega nada a una solicitud.

```
▾ Tasks ◐1 ○2 ✓3/7 ✕1                        guard off
  ◐ Fix the failing test
  ○ Update the README
  ○ Ship the release
  ✓ Write the parser
  ✓ Add fixtures
  ✕ Legacy cleanup
```

## Gestión de tareas

El plugin es un visor, no un editor: **el modelo es dueño de la lista**. Cada vez
que el agente llama a `todowrite`, el panel pasa a esa llamada más reciente, así
que el modelo puede completar, cancelar, editar o agregar tareas a medida que
avanza el trabajo. Vaciar la lista (`todos: []`) también oculta las filas.

Qué refleja el panel:

| Acción del modelo                   | Comportamiento del panel                       |
| ----------------------------------- | ---------------------------------------------- |
| marca una tarea como `completed`    | el glifo pasa a `✓` y la fila se atenúa        |
| marca una tarea como `cancelled`    | el glifo pasa a `✕`, el texto se tacha         |
| edita el `content` de una tarea     | la fila muestra el texto nuevo                 |
| agrega una tarea                    | aparece una fila nueva en el grupo correcto    |
| mueve una tarea a `in_progress`     | la fila pasa al principio de la lista          |
| escribe una lista vacía             | las filas desaparecen, queda el estado vacío   |

Las llamadas `todowrite` en streaming o fallidas se ignoran: el panel conserva la
última lista completa en lugar de parpadear con JSON parcial.

## Cómo funciona

- La TUI lee el transcript de la sesión a través de la API de datos del plugin y
  busca la última llamada `todowrite` válida, respetando el punto de revert de la
  sesión.
- Solo se derivan las filas renderizadas, dentro del proceso de la TUI. No se
  inyecta nada en el contexto del modelo.
- El estado se codifica con glifos y colores del tema:

  | Estado         | Glifo | Color               |
  | -------------- | ----- | ------------------- |
  | en progreso    | `◐`   | warning / amarillo  |
  | pendiente      | `○`   | atenuado            |
  | completada     | `✓`   | success / verde     |
  | cancelada      | `✕`   | tenue, tachada      |

- Las filas se ordenan en progreso → pendiente → completada → cancelada.
- Haz clic en el encabezado para expandir o colapsar. El estado se persiste por
  sesión.

## Desplazamiento con el mouse

La lista es un scroll box nativo, así que no necesita teclas ni bindings extra:

- **Rueda sobre la lista** para desplazarla.
- **Arrastrar la barra de desplazamiento** en el borde derecho de la lista.
- Cuando todo entra en pantalla, no se dibuja la barra.
- `maxRows` limita cuántas filas se ven antes de empezar a desplazar;
  `maxRows: 0` quita el límite y desactiva el desplazamiento.

## Requisitos

- OpenCode `2.4` o superior (TUI de V2).
- Habilitar la herramienta nativa experimental de tareas en
  `~/.config/opencode/opencode.json`:

  ```json
  {
    "experimental": { "todo": true }
  }
  ```

  Después de eso, el agente tiene disponible la herramienta `todowrite` y escribe
  la lista que muestra este plugin.

## Instalación

Un solo comando, sin editar archivos a mano:

```sh
opencode plugin add opencodev2-todo-plugin
```

`opencode plugin add` instala el paquete desde npm y lo registra en la
configuración global automáticamente. Como es un plugin exclusivo de la TUI, se
registra en `~/.config/opencode/cli.json` y sigue activo incluso contra un
servidor remoto.

Un nombre sin versión queda fijo en la versión que se instaló. Si quieres que
OpenCode siga las publicaciones por su cuenta, instala un tag o un rango:

```sh
opencode plugin add opencodev2-todo-plugin@latest
opencode plugin add opencodev2-todo-plugin@^0.1.0
```

Más adelante, `opencode plugin update` lo actualiza y
`opencode plugin remove opencodev2-todo-plugin` lo quita.

### Configuración manual

Si prefieres editar `~/.config/opencode/cli.json` por tu cuenta, o necesitas
pasar opciones, la entrada es el mismo nombre del paquete:

```json
{
  "plugins": [
    "-opencode.sidebar.todo",
    {
      "package": "opencodev2-todo-plugin",
      "options": {
        "placement": "composer",
        "maxRows": 6
      }
    }
  ]
}
```

`-opencode.sidebar.todo` desactiva la lista integrada de la barra lateral para que
haya una sola lista de tareas. Quita esa línea si prefieres la barra lateral
nativa además de esta.

### Copia local

Para ejecutar una copia no publicada, apunta la misma entrada al directorio:

```json
{ "plugins": [{ "package": "/absolute/path/to/opencodev2-todo-plugin" }] }
```

Un paquete debe exponer `./tui`; el `package.json` de este repositorio ya lo hace:

```json
{ "exports": { "./tui": "./src/tui.tsx" } }
```

No hace falta ningún paso de build. OpenCode carga la parte TUI desde el código
fuente, así que el tarball publicado incluye `src/` tal cual.

## Opciones

| Opción          | Por defecto | Descripción                                                       |
| --------------- | ----------- | ----------------------------------------------------------------- |
| `placement`     | `composer`  | `composer` (sobre el prompt), `sidebar` o `both`.                 |
| `maxRows`       | `6`         | Filas visibles antes de desplazar; `0` muestra todo.              |
| `keybindToggle` | ninguna     | Atajo que muestra/oculta el widget (también en la paleta).        |
| `keybindExpand` | ninguna     | Atajo que expande/colapsa la lista (también en la paleta).        |
| `keybindGuard`  | ninguna     | Atajo que alterna el plan guard (también en la paleta).           |

## Comandos

Todos los comandos están en la paleta de comandos (`ctrl+p`), en el grupo `Todo`:

- **Toggle task list** — oculta o muestra el widget en la sesión actual.
- **Expand or collapse task list** — alterna entre el encabezado y las filas.
- **Toggle plan guard** — invierte la preferencia global del guard.

## Plan guard

El encabezado muestra `guard off` (por defecto) o `guard on`. Haz clic, usa la
paleta de comandos o asigna `keybindGuard`. La preferencia es global y persistente.

Conviene tener presente su alcance: un plugin exclusivo de la TUI no puede
bloquear una llamada de herramienta, así que el guard no desactiva `todowrite` por
sí solo. Refleja una preferencia; para impedir realmente que el agente escriba
tareas automáticamente, restringe la herramienta donde se define el agente:

```yaml
# agent frontmatter
tools:
  todowrite: false
```

El plugin sigue mostrando lo que ya contenga el transcript.

## Desarrollo

```sh
pnpm install
pnpm typecheck
pnpm test
```

Publica desde el repositorio con pnpm:

```sh
pnpm typecheck && pnpm test && pnpm publish
```

`pnpm publish` es el camino probado porque el repositorio declara pnpm como
gestor de paquetes. npm publica el mismo tarball; solo falla si una entrada
`devEngines` nombra un gestor distinto del que usas para publicar.

Lo que publiques tiene que verificarse como paquete, no como un workspace link.
Genera el tarball con `pnpm pack`, instálalo mediante una entrada de `cli.json` y
abre la TUI antes de que la publicación salga de la máquina.

## Limitaciones

- La compactación puede eliminar la parte `todowrite` del transcript visible; en
  ese caso el widget no muestra nada hasta la siguiente llamada a `todowrite`.
- El plugin solo lee el transcript; nunca guarda la lista de tareas por su cuenta
  (así mantiene el costo cero de tokens).
- Las filas son de una sola línea y se truncan al ancho del panel.
