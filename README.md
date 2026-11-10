# Twitter - Grupo 5 (Webapp)

## Integrantes

- Ramírez Victor
- Rando Tomás
- Ruiz Joaquín
- Castinelli Leonel

## Descripción

Red social simplificada al estilo Twitter. Los usuarios se registran, inician sesión y publican mensajes de texto, imágenes o ambos en un feed común y paginado. La aplicación está disponible en versión web y móvil, que comparten cuentas y publicaciones a través del mismo backend. Todo corre en un cluster de Kubernetes administrado con GitOps (Flux).

Este repositorio contiene el **frontend web**.

## Repositorios

- [grupo5-webapp](https://github.com/FING-middlewares-distribuidos-2026/grupo5-webapp): frontend web.
- [grupo5-mobile](https://github.com/FING-middlewares-distribuidos-2026/grupo5-mobile): aplicación móvil.
- [grupo5-backend](https://github.com/FING-middlewares-distribuidos-2026/grupo5-backend): API REST.
- [grupo5-middlewares-cluster-config](https://github.com/FING-middlewares-distribuidos-2026/grupo5-middlewares-cluster-config): configuración del cluster (GitOps).

## Diseño

El sistema se compone de cuatro componentes desarrollados por nosotros:

- **Webapp**: SPA en React + Vite, servida por nginx. Maneja el login/registro, el feed paginado y la creación de publicaciones con imagen. Se comunica con el backend mediante REST y un JWT Bearer.
- **Mobile**: aplicación React Native / Expo para Android con las mismas funcionalidades que la web. Guarda el JWT en SecureStore y se distribuye como APK generado con EAS.
- **Backend**: API REST en Java 21 + Spring Boot. Gestiona usuarios, autenticación JWT y publicaciones. Persiste los datos en Cassandra y las imágenes en un almacenamiento compatible con S3. Escala horizontalmente con un HPA (de 1 a 5 réplicas según el uso de CPU).
- **middlewares-cluster-config**: repositorio GitOps con todos los manifiestos del cluster. Flux observa la rama `main` y aplica los cambios automáticamente, así que mergear un PR equivale a desplegar.

Componentes de terceros que se usan:

- **Flux**: GitOps.
- **MetalLB**: IPs fijas para los servicios `LoadBalancer`.
- **Cassandra** (cass-operator): base de datos (3 nodos).
- **SeaweedFS**: almacenamiento de objetos S3.
- **Prometheus, Alertmanager, Grafana, Loki, Alloy y Blackbox Exporter**: monitoreo, logs y alertas (con notificaciones a Telegram).
- **Actions Runner Controller (ARC)**: runners de GitHub Actions dentro del cluster.

```mermaid
flowchart LR
    Web[Webapp] -- REST + JWT --> Back[Backend]
    Mobile[Mobile] -- REST + JWT --> Back
    Back --> Cassandra[(Cassandra)]
    Back --> S3[(SeaweedFS S3)]
    Config[cluster-config] -- Flux --> Cluster{{Cluster Kubernetes}}
```

### Uso

Desde la red de la facultad (o a través de la VPN o ZeroTier):

- Frontend: [http://10.66.51.52](http://10.66.51.52)
- Backend: `http://10.66.51.51:8080/api/v1`

### Despliegue

El despliegue se hace con **Flux**. No se aplica nada a mano con `kubectl`: cada cambio en la rama `main` de `grupo5-middlewares-cluster-config` se aplica al cluster en aproximadamente un minuto.

El flujo de CI/CD de la webapp es el siguiente:

1. En cada PR y push, se ejecutan los tests (`npm test`) y el build (`vite build`) en runners ARC dentro del cluster.
2. En `main`, se calcula la próxima versión (`vX.Y.Z`), se publica la imagen en GHCR y se crea el tag en Git.
3. Se abre automáticamente un PR en el repo de configuración del cluster con el nuevo tag de imagen.
4. Al mergear ese PR, Flux actualiza el Deployment `twitter-frontend`.

El frontend se expone mediante un Service `LoadBalancer` con IP fija de MetalLB (`10.66.51.52:80`).

## Desarrollo local

Requisitos: Node.js 22.

```sh
npm ci
cp .env.example .env   
npm run dev
```

Otros comandos:

```sh
npm test         
npm run build    
docker build --build-arg VITE_API_BASE_URL=http://10.66.51.51:8080/api/v1 -t grupo5-webapp .
```

`VITE_API_BASE_URL` se incorpora al bundle al compilar, así que si cambia hay que volver a generar la imagen.
