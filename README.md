# Radio Online

Las emisoras de **TotalPlayer** (Windows) y **My_Player** (Android), para escucharlas desde cualquier navegador.

- La web solo **lee** la lista: se cambia desde las aplicaciones con **Radio › Subir mi lista**.
- Los datos están en Supabase (tabla `radio_emisoras` y logos en `radio-logos`); cualquiera puede leerlos, solo el dueño cambiarlos.
- Las emisoras que solo emiten por `http://` puede que no suenen aquí (la web va por https); sí en las aplicaciones.

## Publicar en GitHub Pages

1. Sube todos estos archivos a la raíz del repositorio (`index.html`, `app.js`, `style.css`, `icono.png` y la carpeta `logos`).
2. En el repositorio: **Settings › Pages › Build and deployment › Source: Deploy from a branch**, rama `main`, carpeta `/ (root)` › **Save**.
3. A los pocos minutos la web está en `https://TU-USUARIO.github.io/radio_online/`.
