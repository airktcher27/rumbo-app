# Rumbo

Radar de empleo y convocatorias (forense, clínica, datos e investigación) y tu ruta a posgrado y becas, con fechas, requisitos y documentos. Parte de las Apps de Mateo: los seis estilos (Sereno, Daylight, Panel, Gatitos, Tinta y Sobrio con sus 12 tonos) en claro, oscuro y negro, la capa de movimiento común (Ajustes → Movimiento: según el sistema, completo, suave o apagado) y sincronización cifrada con el módulo común. El tema Sobrio y el movimiento vienen de `diseno-apps` (versión 1.0.0); para actualizarlos se corre su `herramientas/copiar.py`.

## Qué hace

- **Radar.** Cada mañana (7:07, hora de Bogotá) un revisor en GitHub Actions lee las convocatorias de Minciencias, los procesos de la CNSC y las fuentes que agregues (feeds RSS, por ejemplo alertas de Google). Clasifica cada novedad por área y la deja en la app. Los lunes (o el día que elijas) te manda un **resumen semanal** por ntfy.
- **Portales de empleo.** LinkedIn, Indeed, Computrabajo, elempleo y el Servicio Público de Empleo no permiten que un programa lea sus ofertas: Rumbo te deja tus búsquedas listas para abrir, y no las raspa.
- **Ruta.** Colfuturo, Fulbright, DAAD–COLFUTURO y maestrías en psicología forense / ciencia del comportamiento computacional, con fechas tomadas de las páginas oficiales (cada una dice cuándo se consultó). Lo que la página aún no publica sale como «por anunciar». Puedes agregar tus propias becas, maestrías y fechas.
- **Recordatorios.** El revisor te avisa por ntfy 30, 14, 7 y 1 días antes de cada fecha que sigues (lo cambias en Ajustes), incluidos los cierres que anotes en las ofertas guardadas.
- **Páginas que cambian.** El día del resumen, el revisor mira las páginas oficiales que sigues y te marca las que cambiaron, para que vuelvas a revisar fechas.
- **Documentos.** Una sola lista con lo que piden las postulaciones que sigues; cada documento se marca una vez (falta → en proceso → listo).

## Cómo se respetan las fuentes

- Solo se leen feeds RSS y páginas públicas, **una vez al día**, con un agente que se identifica como Rumbo.
- Antes de leer, el revisor consulta el `robots.txt` del sitio; si no lo permite, la fuente queda en pausa con un aviso.
- Los portales comerciales solo se abren como enlaces en tu navegador.

## Puesta en marcha

1. Haz público `rumbo-app` y activa **Settings → Pages** (rama `main`, carpeta raíz).
2. Crea un token *fine-grained* con acceso a `rumbo-datos` y `rumbo-app`, y los permisos **Contents: Read and write** y **Actions: Read and write**.
3. Abre la app, toca **Conectar**, pon tu usuario, el repo `rumbo-datos` y el token, y crea una contraseña de cifrado solo para Rumbo.
4. En `rumbo-app → Settings → Secrets and variables → Actions` crea `RUMBO_TOKEN` (el mismo token) y `RUMBO_CLAVE` (la contraseña).
5. En Ajustes → Avisos al celular, genera tu tema de ntfy, suscríbete en el celular y envía un aviso de prueba.
6. Toca **Buscar ahora**. La primera lectura de cada fuente solo toma nota de lo que ya había; desde ahí, lo nuevo aparece en el radar.

## Para desarrollar

```
npm test
```

Las pruebas usan páginas y feeds de ejemplo; no salen a internet.
