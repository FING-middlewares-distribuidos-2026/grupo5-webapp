# Twitter web

El front llama directamente a `http://10.66.50.2:8080/api/v1`, sin proxy.

Para ejecutar: `npm install` y `npm run dev`. Abrir `http://localhost:5173`.
Para cambiar el backend, copiar `.env.example` a `.env` y ajustar `VITE_API_BASE_URL`
(incluyendo `/api/v1`). Reiniciar Vite luego de modificar la variable. En producción,
la variable se incorpora al ejecutar `npm run build`.

El backend debe permitir el origen del front en `CORS_ALLOWED_ORIGINS`, por ejemplo
`http://localhost:5173,http://127.0.0.1:5173`. Para un despliegue, agregar el origen
exacto desde el que se sirve el front. Debe admitir `Authorization` y `Content-Type`.

Login y registro guardan el JWT en `sessionStorage`; las solicitudes protegidas usan
`Authorization: Bearer`. Al recibir 401, el front limpia la sesión y vuelve al login.
El cierre de sesión es local porque el backend no implementa logout ni renovación.

El feed usa paginación de 20 publicaciones. Para publicar con imagen, primero se
sube multipart `file` a `/imagenes` y luego se envía JSON a `/publicaciones`.
Los endpoints de imágenes requieren `STORAGE_S3_ENABLED=true`. Actualmente el backend
sólo permite descargar imágenes al propietario; las publicaciones de otros autores
muestran un aviso en lugar de la imagen.

Validación: `npm test` y `npm run build`.

Los tests del front usan el runner de Node, Testing Library y JSDOM. Se ejecutan
con `npm test` y no necesitan que el backend esté disponible: las respuestas HTTP
y los servicios se simulan dentro de las pruebas.

- `tests/views.test.mjs`: interacción con login y registro, validación, publicación,
  selección y limpieza de imágenes, controles del feed y mensajes de error.
- `tests/controller.test.mjs`: restauración y cierre de sesión, paginación,
  actualización automática, publicaciones y respuestas que llegan fuera de orden.
- `tests/apiClient.test.mjs`: contratos HTTP, JWT, subida multipart, descarga binaria
  y manejo de errores de red, autenticación y almacenamiento del navegador.
